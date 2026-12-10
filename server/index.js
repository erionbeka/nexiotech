import "dotenv/config";
import express from "express";
import session from "express-session";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { products as seedProducts } from "../src/catalog.js";
import { runMigrations } from "./migrations.js";
import { BetterSqliteSessionStore } from "./session-store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const dataDir = path.resolve(root, process.env.DATA_DIR || "data");
const uploadDir = path.resolve(root, process.env.UPLOAD_DIR || path.join("public", "uploads"));
await mkdir(dataDir, { recursive: true });
await mkdir(uploadDir, { recursive: true });

const production = process.env.NODE_ENV === "production";
// Production defaults to Secure cookies; Docker Compose explicitly disables them for localhost HTTP.
const secureSessionCookie = process.env.SESSION_COOKIE_SECURE === "true" || (production && process.env.SESSION_COOKIE_SECURE !== "false");
const sessionSecret = process.env.SESSION_SECRET;
if (production && (!sessionSecret || sessionSecret.length < 32)) {
  throw new Error("SESSION_SECRET must be set to a random value of at least 32 characters in production.");
}

const db = new Database(path.join(dataDir, "nexio.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
runMigrations(db);
const count = db.prepare("SELECT COUNT(*) AS count FROM products").get().count;
if (!count) {
 const insert = db.prepare(`INSERT INTO products
 (id,brand,category,sq,en,price,oldPrice,image,label,featured,newArrival,status,stock,descriptionSq,descriptionEn,specsJson,availability,warrantyText,deliveryText)
 VALUES (@id,@brand,@category,@sq,@en,@price,@oldPrice,@image,@label,@featured,@newArrival,@status,@stock,@descriptionSq,@descriptionEn,@specsJson,@availability,@warrantyText,@deliveryText)`);
 const seed = db.transaction(rows => rows.forEach(p => insert.run({
  id:p.id, brand:p.brand, category:p.category, sq:p.sq, en:p.en, price:p.price,
  oldPrice:p.oldPrice ?? null, image:p.image, label:p.label ?? "",
  featured:p.featured ? 1 : 0, newArrival:p.newArrival ? 1 : 0,
  status:"active", stock:0, descriptionSq:"", descriptionEn:"", specsJson:"{}", availability:"unknown", warrantyText:"", deliveryText:""
 })));
 seed(seedProducts);
}
const adminCount = db.prepare("SELECT COUNT(*) AS count FROM admins").get().count;
if (!adminCount && production && (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD)) {
 throw new Error("No admin exists. Set ADMIN_EMAIL and ADMIN_PASSWORD once to bootstrap the first admin account.");
}
if (!adminCount && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
 const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
 if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || process.env.ADMIN_PASSWORD.length < 14) {
  throw new Error("Initial admin email is invalid or ADMIN_PASSWORD is shorter than 14 characters.");
 }
 db.prepare("INSERT INTO admins(email,passwordHash) VALUES (?,?)").run(email, bcrypt.hashSync(process.env.ADMIN_PASSWORD, 12));
 console.info("Created the initial Nexio admin account from environment configuration.");
}

async function removeUnreferencedUpload(image) {
 const match = /^\/uploads\/([a-zA-Z0-9._-]+)$/.exec(String(image || ""));
 if (!match) return;
 const referenced = db.prepare("SELECT 1 FROM products WHERE image=? LIMIT 1").get(image);
 if (!referenced) await unlink(path.join(uploadDir, match[1])).catch(error => {
  if (error.code !== "ENOENT") console.warn("Could not remove an unreferenced product image:", error.message);
 });
}

async function pruneExpiredOrphanUploads() {
 const files = await readdir(uploadDir, { withFileTypes: true });
 const cutoff = Date.now() - 24 * 60 * 60 * 1000;
 for (const file of files) {
  if (!file.isFile() || !/^[a-zA-Z0-9-]+\.(?:jpg|png|webp|avif)$/.test(file.name)) continue;
  const fullPath = path.join(uploadDir, file.name);
  const details = await stat(fullPath).catch(() => null);
  if (!details || details.mtimeMs > cutoff) continue;
  const image = "/uploads/" + file.name;
  if (!db.prepare("SELECT 1 FROM products WHERE image=? LIMIT 1").get(image)) {
   await unlink(fullPath).catch(error => { if (error.code !== "ENOENT") console.warn("Could not prune an orphaned product image:", error.message); });
  }
 }
}

const app = express();
app.disable("x-powered-by");
if (production) app.set("trust proxy", 1);
app.use(helmet({
 contentSecurityPolicy: { directives: {
  defaultSrc:["'self'"], scriptSrc:["'self'"], styleSrc:["'self'","'unsafe-inline'","https://fonts.googleapis.com"],
  fontSrc:["'self'","https://fonts.gstatic.com","data:"], imgSrc:["'self'","data:","https:"],
  connectSrc:["'self'"], objectSrc:["'none'"], frameAncestors:["'none'"], baseUri:["'self'"], formAction:["'self'"]
 } },
 crossOriginEmbedderPolicy:false
}));
app.use(express.json({ limit:"1mb" }));
app.use(session({
 name:"nexio.sid", secret:sessionSecret || "development-only-change-this-secret",
 resave:false, saveUninitialized:false,
 store:new BetterSqliteSessionStore(db),
 cookie:{ httpOnly:true, sameSite:"lax", secure:secureSessionCookie, maxAge:8*60*60*1000 }
}));

const loginLimiter = rateLimit({ windowMs:15*60*1000, limit:8, standardHeaders:"draft-8", legacyHeaders:false });
const publicProduct = row => row && ({...row, featured:!!row.featured, newArrival:!!row.newArrival, stock:Number(row.stock)});
const allProducts = db.prepare("SELECT * FROM products ORDER BY createdAt DESC, id");
const activeProducts = db.prepare("SELECT * FROM products WHERE status='active' ORDER BY createdAt DESC, id");
const findAdmin = db.prepare("SELECT id,email,passwordHash FROM admins WHERE email=?");
function audit(req,action,entityType,entityId,summary="") { db.prepare("INSERT INTO admin_audit_log(adminId,adminEmail,action,entityType,entityId,summary) VALUES(?,?,?,?,?,?)").run(req.session.adminId||null,req.session.adminEmail||"unknown",action,entityType,String(entityId),String(summary).slice(0,300)); }
function requireAdmin(req,res,next) {
 if (!req.session.adminId) return res.status(401).json({error:"Authentication required."});
 next();
}
function requireCsrf(req,res,next) {
 const origin=req.get("origin");
 if (origin && origin !== `${req.protocol}://${req.get("host")}`) return res.status(403).json({error:"Invalid request origin."});
 if (!req.session.csrfToken || req.get("x-csrf-token") !== req.session.csrfToken) return res.status(403).json({error:"Invalid security token. Refresh and try again."});
 next();
}
function makeCsrf(req) {
 req.session.csrfToken ||= randomUUID();
 return req.session.csrfToken;
}
function cleanProduct(input) {
 const p=input||{};
 const id=String(p.id||"").trim().toLowerCase();
 const brand=String(p.brand||"").trim();
 const category=String(p.category||"").trim();
 const sq=String(p.sq||"").trim(), en=String(p.en||"").trim();
 const price=Number(p.price), oldPrice=p.oldPrice==null||p.oldPrice===""?null:Number(p.oldPrice);
 const stock=Number(p.stock||0), image=String(p.image||"").trim();
 const availability=String(p.availability||"unknown"),warrantyText=String(p.warrantyText||"").trim().slice(0,240),deliveryText=String(p.deliveryText||"").trim().slice(0,240);
 let specs={};try{specs=typeof p.specs==="string"?JSON.parse(p.specs||"{}"):(p.specs||{});}catch{throw new Error("Specifications must be valid JSON.");}
 if(!specs||Array.isArray(specs)||typeof specs!=="object"||Object.keys(specs).length>30)throw new Error("Specifications must be a JSON object with no more than 30 fields.");
 for(const [key,value] of Object.entries(specs)){if(!String(key).trim()||key.length>60||(!["string","number","boolean"].includes(typeof value))||String(value).length>180)throw new Error("Each specification needs a short label and a text, number or boolean value.");}
 if(!["unknown","in_stock","out_of_stock","on_order"].includes(availability))throw new Error("Choose a valid availability status.");
 if (!/^[a-z0-9_-]{2,80}$/.test(id)) throw new Error("SKU must be 2–80 characters using letters, numbers, hyphens or underscores.");
 if (!brand||brand.length>100||!category||category.length>80||!sq||sq.length>160||!en||en.length>160) throw new Error("Complete the required product fields.");
 if (!Number.isFinite(price)||price<0||price>10000000) throw new Error("Enter a valid product price.");
 if (oldPrice!==null&&(!Number.isFinite(oldPrice)||oldPrice<=price)) throw new Error("The old price must be higher than the current price.");
 if (!Number.isInteger(stock)||stock<0||stock>10000000) throw new Error("Enter a valid stock quantity.");
 if(availability==="in_stock"&&stock<1)throw new Error("An in-stock product must have at least one unit recorded.");
 if(availability==="out_of_stock"&&stock>0)throw new Error("An out-of-stock product cannot have a positive stock quantity.");
 if (!/^https:\/\//i.test(image) && !/^\/uploads\/[a-zA-Z0-9._-]+$/.test(image)) throw new Error("Use an HTTPS image URL or upload a product image.");
 return {id,brand,category,sq,en,price,oldPrice,image,label:oldPrice?"OFFER":"",featured:p.featured?1:0,newArrival:p.newArrival?1:0,status:p.status==="archived"?"archived":"active",stock,descriptionSq:String(p.descriptionSq||"").slice(0,5000),descriptionEn:String(p.descriptionEn||"").slice(0,5000),specsJson:JSON.stringify(specs),availability,warrantyText,deliveryText};
}

app.get("/sitemap.xml",(req,res)=>{
 const origin=`${req.protocol}://${req.get("host")}`;
 const rows=activeProducts.all();
 const urls=[{loc:origin+"/",lastmod:new Date().toISOString().slice(0,10)}];
 for(const row of rows)urls.push({loc:origin+"/product/"+encodeURIComponent(row.id),lastmod:String(row.updatedAt||row.createdAt||"").slice(0,10)});
 for(const category of [...new Set(rows.map(row=>row.category))])urls.push({loc:origin+"/category/"+encodeURIComponent(category)});
 const xmlEscape=value=>String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[char]));
 res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url=>`<url><loc>${xmlEscape(url.loc)}</loc>${url.lastmod? `<lastmod>${xmlEscape(url.lastmod)}</lastmod>`:""}</url>`).join("")}</urlset>`);
});
app.get("/api/health", (_req,res)=>{
 const adminCount=db.prepare("SELECT COUNT(*) AS count FROM admins").get().count;
 res.json(production?{ok:true}:{ok:true,diagnostics:{databaseFile:path.join(dataDir,"nexio.sqlite"),adminCount,processId:process.pid}});
});
app.get("/api/products", (_req,res)=>res.json(activeProducts.all().map(row=>({...publicProduct(row),specs:JSON.parse(row.specsJson||"{}")}))));
app.get("/api/auth/me", (req,res)=>res.json({authenticated:!!req.session.adminId,email:req.session.adminEmail||null,csrfToken:makeCsrf(req)}));
app.post("/api/auth/login",loginLimiter,async(req,res)=>{
 const email=String(req.body?.email||"").trim().toLowerCase(), password=String(req.body?.password||"");
 const admin=findAdmin.get(email);
 if(!admin||!(await bcrypt.compare(password,admin.passwordHash))) return res.status(401).json({error:"Email or password is incorrect."});
 req.session.regenerate(err=>{
  if(err)return res.status(500).json({error:"Could not create a secure session."});
  req.session.adminId=admin.id; req.session.adminEmail=admin.email; req.session.csrfToken=randomUUID();
  req.session.save(e=>e?res.status(500).json({error:"Could not save session."}):res.json({authenticated:true,email:admin.email,csrfToken:req.session.csrfToken}));
 });
});
app.post("/api/auth/logout",requireAdmin,requireCsrf,(req,res)=>req.session.destroy(err=>{
 res.clearCookie("nexio.sid",{httpOnly:true,sameSite:"lax",secure:secureSessionCookie});
 if(err)return res.status(500).json({error:"Could not end session."});
 res.json({ok:true});
}));
app.get("/api/admin/products",requireAdmin,(_req,res)=>res.json(allProducts.all().map(row=>({...publicProduct(row),specs:JSON.parse(row.specsJson||"{}")}))));
app.get("/api/admin/audit-log",requireAdmin,(req,res)=>{const limit=Math.min(100,Math.max(1,Number(req.query.limit)||30));res.json(db.prepare("SELECT id,adminEmail,action,entityType,entityId,summary,createdAt FROM admin_audit_log ORDER BY id DESC LIMIT ?").all(limit));});
app.post("/api/admin/products",requireAdmin,requireCsrf,(req,res)=>{
 try{
  const p=cleanProduct(req.body);
  db.prepare(`INSERT INTO products(id,brand,category,sq,en,price,oldPrice,image,label,featured,newArrival,status,stock,descriptionSq,descriptionEn,specsJson,availability,warrantyText,deliveryText)
  VALUES(@id,@brand,@category,@sq,@en,@price,@oldPrice,@image,@label,@featured,@newArrival,@status,@stock,@descriptionSq,@descriptionEn,@specsJson,@availability,@warrantyText,@deliveryText)`).run(p);
  audit(req,"product.create","product",p.id,`${p.brand} · ${p.sq}`);
  res.status(201).json({...publicProduct(db.prepare("SELECT * FROM products WHERE id=?").get(p.id)),specs:JSON.parse(p.specsJson)});
 }catch(e){res.status(e.code==="SQLITE_CONSTRAINT_PRIMARYKEY"?409:400).json({error:e.message.includes("UNIQUE")?"That SKU already exists.":e.message});}
});
app.put("/api/admin/products/:id",requireAdmin,requireCsrf,async(req,res)=>{
 try{
  const previous = db.prepare("SELECT image FROM products WHERE id=?").get(req.params.id);
  const p=cleanProduct({...req.body,id:req.params.id});
  const result=db.prepare(`UPDATE products SET brand=@brand,category=@category,sq=@sq,en=@en,price=@price,oldPrice=@oldPrice,image=@image,label=@label,featured=@featured,newArrival=@newArrival,status=@status,stock=@stock,descriptionSq=@descriptionSq,descriptionEn=@descriptionEn,specsJson=@specsJson,availability=@availability,warrantyText=@warrantyText,deliveryText=@deliveryText,updatedAt=CURRENT_TIMESTAMP WHERE id=@id`).run(p);
  if(!result.changes)return res.status(404).json({error:"Product not found."});
  const saved = db.prepare("SELECT * FROM products WHERE id=?").get(p.id);
  if (previous?.image && previous.image !== saved.image) await removeUnreferencedUpload(previous.image);
  audit(req,"product.update","product",p.id,`${p.brand} · ${p.sq}`);
  res.json({...publicProduct(saved),specs:JSON.parse(saved.specsJson||"{}")});
 }catch(e){res.status(400).json({error:e.message});}
});
app.delete("/api/admin/products/:id",requireAdmin,requireCsrf,async(req,res)=>{
 const existing = db.prepare("SELECT image FROM products WHERE id=?").get(req.params.id);
 const result=db.prepare("DELETE FROM products WHERE id=?").run(req.params.id);
 if(!result.changes)return res.status(404).json({error:"Product not found."});
 if (existing?.image) await removeUnreferencedUpload(existing.image);
 audit(req,"product.delete","product",req.params.id,"Product permanently deleted");
 res.json({ok:true});
});

const quoteLimiter=rateLimit({windowMs:60*60*1000,limit:10,standardHeaders:"draft-8",legacyHeaders:false});
app.post("/api/quote-requests",quoteLimiter,(req,res)=>{
 try{
  const body=req.body||{};
  const customerName=String(body.customerName||"").trim().slice(0,120);
  const email=String(body.email||"").trim().toLowerCase();
  const phone=String(body.phone||"").trim().slice(0,40);
  const city=String(body.city||"").trim().slice(0,100);
  const note=String(body.note||"").trim().slice(0,1500);
  const incoming=Array.isArray(body.items)?body.items:[];
  if(customerName.length<2||!/^\S+@\S+\.\S+$/.test(email)||phone.length<5||city.length<2)throw new Error("Enter your name, valid email, phone number and city.");
  if(!incoming.length||incoming.length>50)throw new Error("Your request must contain between 1 and 50 products.");
  const getProduct=db.prepare("SELECT id,brand,sq,en,price,status FROM products WHERE id=?");
  const items=[],seen=new Set(),priceChanges=[];let total=0;
  for(const entry of incoming){
   const id=String(entry?.id||"");const qty=Number(entry?.qty);
   const expectedUnitPrice=Number(entry?.expectedUnitPrice);
   if(seen.has(id)||!Number.isInteger(qty)||qty<1||qty>99)throw new Error("One or more product quantities are invalid.");
   if(!Number.isFinite(expectedUnitPrice)||expectedUnitPrice<0)throw new Error("Refresh your cart and review the product prices before submitting.");
   seen.add(id);const product=getProduct.get(id);
   if(!product||product.status!=="active")throw new Error("A selected product is no longer available. Refresh the catalogue and try again.");
   if(Math.round(expectedUnitPrice*100)!==Math.round(product.price*100)){
    priceChanges.push({id:product.id,nameSq:product.sq,nameEn:product.en,previousPrice:expectedUnitPrice,currentPrice:product.price});
   }
   const lineTotal=Number((product.price*qty).toFixed(2));total+=lineTotal;
   items.push({id:product.id,brand:product.brand,nameSq:product.sq,nameEn:product.en,unitPrice:product.price,quantity:qty,lineTotal});
  }
  if(priceChanges.length)return res.status(409).json({error:"One or more product prices have changed. Review the updated prices and submit again.",priceChanges});
  const reference=randomUUID();
  db.prepare("INSERT INTO quote_requests(id,customerName,email,phone,city,note,itemsJson,total) VALUES(?,?,?,?,?,?,?,?)")
   .run(reference,customerName,email,phone,city,note,JSON.stringify(items),Number(total.toFixed(2)));
  res.status(201).json({ok:true,reference,total:Number(total.toFixed(2))});
 }catch(e){res.status(400).json({error:e.message});}
});
app.get("/api/admin/quote-requests",requireAdmin,(req,res)=>{
 const query=String(req.query.q||"").trim().slice(0,120);
 const status=String(req.query.status||"all");
 const allowedStatuses=["new","contacted","confirmed","processing","shipped","completed","cancelled"];
 if(status!=="all"&&!allowedStatuses.includes(status))return res.status(400).json({error:"Invalid request status filter."});
 const limitRaw=Number(req.query.limit??20),offsetRaw=Number(req.query.offset??0);
 if(!Number.isInteger(limitRaw)||limitRaw<1||limitRaw>100||!Number.isInteger(offsetRaw)||offsetRaw<0||offsetRaw>1000000)return res.status(400).json({error:"Invalid pagination values."});
 const where=[],params=[];
 if(status!=="all"){where.push("status=?");params.push(status);}
 if(query){where.push("(customerName LIKE ? OR email LIKE ? OR phone LIKE ? OR city LIKE ? OR id LIKE ? OR note LIKE ?)");const term="%"+query+"%";params.push(term,term,term,term,term,term);}
 const clause=where.length?" WHERE "+where.join(" AND "):"";
 const total=db.prepare("SELECT COUNT(*) AS total FROM quote_requests"+clause).get(...params).total;
 const rows=db.prepare("SELECT * FROM quote_requests"+clause+" ORDER BY createdAt DESC,id DESC LIMIT ? OFFSET ?").all(...params,limitRaw,offsetRaw);
 res.json({items:rows.map(row=>({...row,items:JSON.parse(row.itemsJson)})),total,limit:limitRaw,offset:offsetRaw});
});
app.patch("/api/admin/quote-requests/:id",requireAdmin,requireCsrf,(req,res)=>{
 const current=db.prepare("SELECT status,adminNote FROM quote_requests WHERE id=?").get(req.params.id);
 if(!current)return res.status(404).json({error:"Request not found."});
 const status=req.body?.status===undefined?current.status:String(req.body.status);
 const adminNote=req.body?.adminNote===undefined?current.adminNote:String(req.body.adminNote).trim().slice(0,1500);
 if(!["new","contacted","confirmed","processing","shipped","completed","cancelled"].includes(status))return res.status(400).json({error:"Invalid request status."});
 db.prepare("UPDATE quote_requests SET status=?,adminNote=?,updatedAt=CURRENT_TIMESTAMP WHERE id=?").run(status,adminNote,req.params.id);
 audit(req,req.body?.adminNote===undefined?"quote.status":"quote.note","quote_request",req.params.id,req.body?.adminNote===undefined?"Status changed to "+status:"Internal note updated");
 res.json({ok:true,status,adminNote});
});

const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024,files:1}});
app.post("/api/admin/uploads",requireAdmin,requireCsrf,upload.single("image"),async(req,res,next)=>{
 try{
  if(!req.file)return res.status(400).json({error:"Choose an image first."});
  const type=await fileTypeFromBuffer(req.file.buffer);
  const allowed={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/avif":"avif"};
  if(!type||!allowed[type.mime])return res.status(415).json({error:"Only JPEG, PNG, WebP and AVIF images are allowed."});
  await pruneExpiredOrphanUploads();
  const name=`${randomUUID()}.${allowed[type.mime]}`;
  await writeFile(path.join(uploadDir,name),req.file.buffer,{flag:"wx",mode:0o644});
  res.status(201).json({url:`/uploads/${name}`});
 }catch(error){next(error);}
});
app.use("/api",(_req,res)=>res.status(404).json({error:"API endpoint not found."}));
app.use("/uploads",express.static(uploadDir,{immutable:true,maxAge:"1y",fallthrough:false}));
app.use((error,req,res,next)=>{
 if(res.headersSent)return next(error);
 const status=error.code==="LIMIT_FILE_SIZE"?413:Number.isInteger(error.status)?error.status:500;
 if(status>=500)console.error("Request failed:",error);
 res.status(status).json({error:status===413?"Image exceeds the 8 MB upload limit.":status>=500?"The server could not complete the request.":error.message||"Request failed."});
});
app.use(express.static(path.join(root,"dist"),{index:false}));
app.get("*",(req,res)=>res.sendFile(path.join(root,"dist","index.html")));
const port=Number(process.env.PORT||4174);
app.listen(port,"0.0.0.0",()=>console.info(`Nexio Tech server listening on ${port}`));
