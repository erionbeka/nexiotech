import { categories, industrySolutions, products as seedProducts } from "./catalog.js";
import { renderAdminPage } from "./admin.js";
import { copy } from "./copy.js";
import "./styles.css";
import "./experience.css";

const app = document.querySelector("#app");
const state = { lang:"sq", adminEdit:null, adminQuery:"", adminReady:false, adminAuthenticated:false, adminEmail:null, csrfToken:null, adminRequests:[], adminRequestQuery:"", adminRequestStatus:"all", adminRequestOffset:0, adminRequestTotal:0, adminRequestLimit:20, adminProductPage:0, adminProductLimit:15, adminAuditLogs:[], catalogLoaded:false, filter:"all", industry:null, mode:null, query:"", brandFilter:"all", availabilityFilter:"all", sortBy:"featured", minPrice:"", maxPrice:"", recCategory:"all", catalogPage:0, recPage:0, cart:readStore("nexio-cart",[]), saved:readStore("nexio-saved",[]), modal:null, heroSlide:0 };
const t = (key) => copy[state.lang][key] ?? key;
const money = (value) => new Intl.NumberFormat(state.lang === "sq" ? "de-DE" : "en-IE",{style:"currency",currency:"EUR",maximumFractionDigits:2}).format(value);
const safe = (value) => String(value).replace(/[&<>"']/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function readStore(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
let products = seedProducts.map(p=>({...p,status:"active",stock:0}));
async function apiRequest(url, options={}) {
 const headers={...(options.headers||{})};
 if(options.body && !(options.body instanceof FormData)) headers["Content-Type"]="application/json";
 if(options.method && !["GET","HEAD"].includes(options.method.toUpperCase()) && state.csrfToken) headers["X-CSRF-Token"]=state.csrfToken;
 const response=await fetch(url,{credentials:"same-origin",...options,headers});
 const data=await response.json().catch(()=>({}));
 if(!response.ok){const error=new Error(data.error||"The request could not be completed.");error.data=data;throw error;}
 return data;
}
async function loadPublicProducts(){
 try{const rows=await apiRequest("/api/products");if(Array.isArray(rows)&&routeFromHash().type!=="admin")products=rows;}
 catch(error){console.warn("Product API unavailable; using the illustrative local catalogue.",error);}
 finally{state.catalogLoaded=true;}
}
async function loadAdminRequests(){
 const params=new URLSearchParams({limit:String(state.adminRequestLimit),offset:String(state.adminRequestOffset),status:state.adminRequestStatus});
 if(state.adminRequestQuery.trim())params.set("q",state.adminRequestQuery.trim());
 const result=await apiRequest("/api/admin/quote-requests?"+params.toString());
 state.adminRequests=result.items;state.adminRequestTotal=result.total;
}
async function loadAdmin(){
 try{
  const auth=await apiRequest("/api/auth/me");
  state.adminAuthenticated=auth.authenticated;state.adminEmail=auth.email;state.csrfToken=auth.csrfToken;
  if(state.adminAuthenticated){products=await apiRequest("/api/admin/products");await loadAdminRequests();state.adminAuditLogs=await apiRequest("/api/admin/audit-log?limit=30");}
 }catch(error){state.adminAuthenticated=false;}
 renderAdmin();
}
async function handleAdminProductSubmit(event){
 event.preventDefault();const form=event.target,fd=new FormData(form),editing=products.find(p=>p.id===state.adminEdit);
  const id=String(fd.get("sku")||"").trim().toLowerCase().replace(/[^a-z0-9_-]/g,"-");
  const price=Number(fd.get("price")),oldRaw=fd.get("oldPrice"),oldPrice=oldRaw===""?null:Number(oldRaw);
  if(oldPrice!==null&&oldPrice<=price){toast(state.lang==="sq"?"Çmimi i vjetër duhet të jetë më i lartë.":"Old price must be higher than current price.");return;}
  let image=String(fd.get("image")||"").trim();
  try{
   const imageFile=fd.get("imageFile");
   if(imageFile&&imageFile.size){const upload=new FormData();upload.append("image",imageFile);const result=await apiRequest("/api/admin/uploads",{method:"POST",body:upload});image=result.url;}
   const item={id:editing?.id||id,brand:String(fd.get("brand")).trim(),category:String(fd.get("category")),sq:String(fd.get("sq")).trim(),en:String(fd.get("en")).trim(),price,oldPrice,image,stock:Math.max(0,Number(fd.get("stock")||0)),descriptionSq:String(fd.get("descriptionSq")||"").trim(),descriptionEn:String(fd.get("descriptionEn")||"").trim(),specs:String(fd.get("specs")||"{}").trim(),availability:String(fd.get("availability")||"unknown"),warrantyText:String(fd.get("warrantyText")||"").trim(),deliveryText:String(fd.get("deliveryText")||"").trim(),featured:fd.has("featured"),newArrival:fd.has("newArrival"),status:String(fd.get("status")||"active")};
   if(!item.id||!item.brand||!item.sq||!item.en||!item.image||!Number.isFinite(price)||price<0){toast(state.lang==="sq"?"Kontrollo fushat e detyrueshme dhe foton.":"Check required fields and product image.");return;}
   const saved=await apiRequest(editing?"/api/admin/products/"+encodeURIComponent(editing.id):"/api/admin/products",{method:editing?"PUT":"POST",body:JSON.stringify(item)});
   products=editing?products.map(p=>p.id===editing.id?saved:p):[saved,...products];state.adminAuditLogs=await apiRequest("/api/admin/audit-log?limit=30");state.adminEdit=null;state.adminQuery="";renderAdmin();toast(state.lang==="sq"?"Produkti u ruajt në server.":"Product saved to the shared catalogue.");
  }catch(e){toast(e.message);}
 
}
function renderAdmin(){
 app.innerHTML=renderAdminPage({products,categories,lang:state.lang,editingId:state.adminEdit,query:state.adminQuery,authenticated:state.adminAuthenticated,user:state.adminEmail,requests:state.adminRequests,requestTotal:state.adminRequestTotal,requestQuery:state.adminRequestQuery,requestStatus:state.adminRequestStatus,requestOffset:state.adminRequestOffset,requestLimit:state.adminRequestLimit,productPage:state.adminProductPage,productLimit:state.adminProductLimit,auditLogs:state.adminAuditLogs});
 const productForm=app.querySelector("#admin-product-form");
 if(!state.adminReady){state.adminReady=true;loadAdmin();}
}
function persist(){localStorage.setItem("nexio-cart",JSON.stringify(state.cart));localStorage.setItem("nexio-saved",JSON.stringify(state.saved))}
function productName(p){return p[state.lang]}
function productCard(p){
 const saved=state.saved.includes(p.id),badge=p.oldPrice?(state.lang==="sq"?"OFERTË":"OFFER"):p.newArrival?(state.lang==="sq"?"I RI":"NEW"):p.label;
 return `<article class="product-card"><div class="product-visual">${badge?`<span class="product-label ${p.oldPrice?"is-sale":""}">${safe(badge)}</span>`:""}<button class="save-button ${saved?"is-saved":""}" data-action="save" data-id="${p.id}" aria-label="Save product">${saved?"♥":"♡"}</button><a class="product-open" href="/product/${encodeURIComponent(p.id)}"><img src="${safe(p.image)}" alt="${safe(productName(p))}" loading="lazy"></a></div><div class="product-info"><h3><a class="product-title-link" href="/product/${encodeURIComponent(p.id)}">${safe(productName(p))}</a></h3><div class="product-buyline"><div class="product-price-wrap"><strong class="product-price ${p.oldPrice?"is-discounted":""}">${money(p.price)}</strong>${p.oldPrice?`<del>${money(p.oldPrice)}</del><span class="product-sale-badge">-${Math.round((1-p.price/p.oldPrice)*100)}%</span>`:""}</div></div></div></article>`;
}
function routeFromHash(){const h=location.hash||"";if(h==="#/admin"||h.startsWith("#/admin?"))return {type:"admin"};let m=h.match(/^#\/product\/([^/?#]+)/)||location.pathname.match(/^\/product\/([^/]+)/);if(m)return {type:"product",id:decodeURIComponent(m[1])};m=h.match(/^#\/category\/([^/?#]+)/)||location.pathname.match(/^\/category\/([^/]+)/);if(m)return {type:"category",id:decodeURIComponent(m[1])};return {type:"home"}}
function go(path){const product=path.match(/^#\/product\/([^/?#]+)/),category=path.match(/^#\/category\/([^/?#]+)/);const target=product?"/product/"+encodeURIComponent(decodeURIComponent(product[1])):category?"/category/"+encodeURIComponent(decodeURIComponent(category[1])):path==="#/"?"/":null;if(target){history.pushState({}, "", target);state.route=routeFromHash();render();window.scrollTo({top:0,behavior:"instant"});return}if(location.hash===path){state.route=routeFromHash();render()}else location.hash=path}
function updateSeo({title,description,structuredData=null,noindex=false}) {
 document.title=title;
 const setMeta=(selector,attribute,value)=>{let node=document.head.querySelector(selector);if(!node){node=document.createElement("meta");if(selector.includes("property="))node.setAttribute("property",selector.match(/property="([^"]+)"/)[1]);else node.setAttribute("name",selector.match(/name="([^"]+)"/)[1]);document.head.append(node);}node.setAttribute(attribute,value);};
 setMeta('meta[name="description"]',"content",description);
 setMeta('meta[property="og:title"]',"content",title);
 setMeta('meta[property="og:description"]',"content",description);
 setMeta('meta[name="robots"]',"content",noindex?"noindex,nofollow":"index,follow,max-image-preview:large");
 let canonical=document.head.querySelector('link[rel="canonical"]');if(!canonical){canonical=document.createElement("link");canonical.rel="canonical";document.head.append(canonical);}canonical.href=location.origin+location.pathname;
 document.getElementById("nexio-structured-data")?.remove();
 if(structuredData){const script=document.createElement("script");script.id="nexio-structured-data";script.type="application/ld+json";script.textContent=JSON.stringify(structuredData);document.head.append(script);}
}
function renderProductPage(p){
 const c=categories.find(x=>x.id===p.category),related=products.filter(x=>x.id!==p.id&&x.category===p.category).slice(0,5);
 updateSeo({title:`${safe(productName(p))} | Nexio Tech`,description:(state.lang==="sq"?`Shiko ${productName(p)} nga ${p.brand} në Nexio Tech.`:`Explore ${productName(p)} by ${p.brand} at Nexio Tech.`),structuredData:{"@context":"https://schema.org","@type":"Product",name:productName(p),image:p.image,description:state.lang==="sq"?p.descriptionSq:p.descriptionEn,sku:p.id,brand:{"@type":"Brand",name:p.brand},category:c?.[state.lang]??p.category,additionalProperty:Object.entries(p.specs||{}).map(([name,value])=>({"@type":"PropertyValue",name,value:String(value)}))}});
 app.innerHTML=`<header class="site-header"><div class="header-main"><a class="brand-lockup" href="/"><span class="brand-symbol">N</span><span>NEXIO<span class="brand-accent">TECH</span></span></a><div class="header-actions"><button class="header-action" data-action="wishlist">♡ <small>${t("saved")}</small></button><button class="header-action" data-action="cart">▣ <small>${t("cart")}</small></button><div class="language-switch"><button data-action="language" data-lang="sq">SQ</button>/<button data-action="language" data-lang="en">EN</button></div></div></div></header><main class="product-page container"><nav class="breadcrumbs"><a href="/">Nexio Tech</a><span>›</span><a href="/category/${encodeURIComponent(p.category)}">${c?.[state.lang]??p.category}</a><span>›</span><span>${safe(productName(p))}</span></nav><section class="product-detail-layout"><div class="product-gallery"><div class="product-gallery-main"><img src="${safe(p.image)}" alt="${safe(productName(p))}"></div><p class="gallery-caption">${state.lang==="sq"?"Foto ilustruese e katalogut":"Illustrative catalogue image"}</p></div><div class="product-purchase-panel"><span class="product-brand">${safe(p.brand)}</span><h1>${safe(productName(p))}</h1><div class="product-detail-pricing"><strong>${money(p.price)}</strong>${p.oldPrice?`<del>${money(p.oldPrice)}</del><span class="detail-discount">-${Math.round((1-p.price/p.oldPrice)*100)}%</span>`:""}</div><p class="product-tax-note">${state.lang==="sq"?"Çmim i listuar në EUR":"Listed price in EUR"}</p><hr><div class="product-availability"><b>●</b><div><strong>${state.lang==="sq"?"Disponueshmëria":"Availability"}</strong><small>${p.availability==="in_stock"?(state.lang==="sq"?"Në stok":"In stock"):p.availability==="out_of_stock"?(state.lang==="sq"?"Jashtë stokut":"Out of stock"):p.availability==="on_order"?(state.lang==="sq"?"Mund të porositet":"Available to order"):(state.lang==="sq"?"Disponueshmëria nuk është konfirmuar.":"Availability has not been confirmed.")}</small></div></div><button class="button button-orange product-buy-cta" data-action="add" data-id="${p.id}">${state.lang==="sq"?"Shto në shportë":"Add to cart"} →</button><p class="product-order-note">${state.lang==="sq"?"Pagesa dhe porosia online nuk janë aktivizuar ende.":"Online checkout and payment are not yet enabled."}</p></div></section><section class="product-information"><nav class="product-info-tabs"><a href="#description">${state.lang==="sq"?"Përshkrimi":"Description"}</a><a href="#specifications">${state.lang==="sq"?"Detajet":"Details"}</a></nav><div class="product-info-columns"><div id="description"><h2>${state.lang==="sq"?"Përshkrimi":"Description"}</h2><p>${safe((state.lang==="sq"?p.descriptionSq:p.descriptionEn)||(state.lang==="sq"?"Përshkrimi i produktit do të shtohet së shpejti.":"Product description coming soon."))}</p></div><div id="specifications"><h2>${state.lang==="sq"?"Detajet":"Details"}</h2><dl><div><dt>Brendi / Brand</dt><dd>${safe(p.brand)}</dd></div><div><dt>${state.lang==="sq"?"Kategoria":"Category"}</dt><dd>${safe(c?.[state.lang]??p.category)}</dd></div><div><dt>SKU</dt><dd>${safe(p.id.toUpperCase())}</dd></div><div><dt>${state.lang==="sq"?"Disponueshmëria":"Availability"}</dt><dd>${({in_stock:state.lang==="sq"?"Në stok":"In stock",out_of_stock:state.lang==="sq"?"Jashtë stokut":"Out of stock",on_order:state.lang==="sq"?"Me porosi":"Available to order",unknown:state.lang==="sq"?"E pakonfirmuar":"Unconfirmed"})[p.availability||"unknown"]}</dd></div>${p.warrantyText?`<div><dt>${state.lang==="sq"?"Garancia":"Warranty"}</dt><dd>${safe(p.warrantyText)}</dd></div>`:""}${p.deliveryText?`<div><dt>${state.lang==="sq"?"Dërgesa":"Delivery"}</dt><dd>${safe(p.deliveryText)}</dd></div>`:""}${Object.entries(p.specs||{}).map(([key,value])=>`<div><dt>${safe(key)}</dt><dd>${safe(value)}</dd></div>`).join("")}</dl></div></div></section>${related.length?`<section class="related-products"><h2>${state.lang==="sq"?"Produkte të ngjashme":"Related products"}</h2><div class="product-grid">${related.map(productCard).join("")}</div></section>`:""}</main><footer class="site-footer"><div class="container footer-bottom"><span>© 2026 Nexio Tech</span><a href="mailto:info@nexiotech.com">info@nexiotech.com</a></div></footer>${state.modal?renderModal():""}<div class="toast" id="toast" role="status"></div>`;
}
function renderCategoryPage(id){
 const c=categories.find(x=>x.id===id);if(!c){go("#/");return}
 updateSeo({title:`${c[state.lang]} | Nexio Tech`,description:state.lang==="sq"?`Eksploro ${c.sq} në katalogun Nexio Tech.`:`Explore ${c.en} in the Nexio Tech catalogue.`});
 const items=products.filter(p=>p.status!=="archived"&&p.category===id);
 app.innerHTML=`<header class="site-header"><div class="header-main"><a class="brand-lockup" href="/"><span class="brand-symbol">N</span><span>NEXIO<span class="brand-accent">TECH</span></span></a><div class="header-actions"><button class="header-action" data-action="cart">${t("cart")}</button><button class="header-action" data-action="wishlist">${t("saved")}</button></div></div></header><main class="category-page container"><nav class="breadcrumbs"><a href="/">Nexio Tech</a><span>›</span><span>${c[state.lang]}</span></nav><header class="category-page-heading"><span class="section-kicker">NEXIO TECH / ${id.toUpperCase()}</span><h1>${c[state.lang]}</h1><p>${state.lang==="sq"?"Eksploro produktet në këtë kategori.":"Explore products in this category."}</p><span class="result-count">${items.length} ${state.lang==="sq"?"PRODUKTE":"PRODUCTS"}</span></header><div class="category-product-grid product-grid">${items.map(productCard).join("")||`<p>${state.lang==="sq"?"Produktet do të shtohen së shpejti.":"Products will be added soon."}</p>`}</div></main><footer class="site-footer"><div class="container footer-bottom"><span>© 2026 Nexio Tech</span><a href="mailto:info@nexiotech.com">info@nexiotech.com</a></div></footer>${state.modal?renderModal():""}<div class="toast" id="toast" role="status"></div>`;
}

function visibleProducts(){
 const query=state.query.toLowerCase();
 const matchingIndustryCategories=query?industrySolutions.filter(s=>`${s.sq} ${s.en} ${s.sqText} ${s.enText}`.toLowerCase().includes(query)).flatMap(s=>s.categories):[];
 const result=products.filter(p=>p.status!=="archived"&&(state.filter==="all"||p.category===state.filter)&&(!state.industry||industrySolutions.find(x=>x.id===state.industry)?.categories.includes(p.category))&&(!state.mode||(state.mode==="offers"?Boolean(p.oldPrice):Boolean(p.newArrival)))&&(state.brandFilter==="all"||p.brand===state.brandFilter)&&(state.availabilityFilter==="all"||(p.availability||"unknown")===state.availabilityFilter)&&(state.minPrice===""||p.price>=Number(state.minPrice))&&(state.maxPrice===""||p.price<=Number(state.maxPrice))&&(!query||`${p.brand} ${p.sq} ${p.en} ${categories.find(c=>c.id===p.category)?.sq??""} ${categories.find(c=>c.id===p.category)?.en??""}`.toLowerCase().includes(query)||matchingIndustryCategories.includes(p.category)));
 const sorters={featured:(a,b)=>Number(b.featured)-Number(a.featured)||Number(b.newArrival)-Number(a.newArrival),priceAsc:(a,b)=>a.price-b.price,priceDesc:(a,b)=>b.price-a.price,newest:(a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")),discount:(a,b)=>(b.oldPrice?1-b.price/b.oldPrice:0)-(a.oldPrice?1-a.price/a.oldPrice:0)};
 return result.sort(sorters[state.sortBy]||sorters.featured);
}
function productRail(title,items,tag){
 if(!items.length)return "";
 return `<section class="container shop-section"><div class="shop-section-heading"><div><span class="section-kicker">${tag}</span><h2>${title}</h2></div><a href="#products" class="text-link" data-action="show-all">${state.lang==="sq"?"Shiko të gjitha":"View all"} ↗</a></div><div class="product-grid product-rail">${items.map(productCard).join("")}</div></section>`;
}
function getBanners(){return [
 {eyebrow:state.lang==="sq"?"TEKNOLOGJI PËR BIZNES":"TECHNOLOGY FOR BUSINESS",title:state.lang==="sq"?"Pajisje që e çojnë biznesin përpara.":"Technology that moves your business forward.",text:state.lang==="sq"?"Zgjidhje profesionale për dyqane, zyra, shkolla dhe hapësira pune.":"Professional solutions for retail, offices, education and modern workplaces.",image:"https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=1800",filter:"retail"},
 {eyebrow:state.lang==="sq"?"PUNA MË E MENÇUR":"WORK SMARTER",title:state.lang==="sq"?"Pajisjet e duhura. Produktivitet më i madh.":"The right equipment. Better productivity.",text:state.lang==="sq"?"Laptopë, monitorë, rrjet dhe pajisje zyre për ekipin tënd.":"Laptops, monitors, networking and office equipment for your team.",image:"https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=1800",filter:"computers"},
 {eyebrow:state.lang==="sq"?"SIGURI DHE KONTROLL":"SECURITY & CONTROL",title:state.lang==="sq"?"Mbroje hapësirën. Qëndro i lidhur.":"Protect your space. Stay connected.",text:state.lang==="sq"?"Kamera, sisteme rrjeti dhe teknologji smart për çdo ambient.":"Cameras, network systems and smart technology for every space.",image:"https://images.unsplash.com/photo-1558002038-1055907df827?w=1800",filter:"security"}
]}

function renderBrandIntro(){
 const positions=[
  [-310,-210,-118,-112,-210,-60,.02], [290,-230,-118,-44,110,-180,.13],
  [-330,25,-118,24,-220,150,.24], [310,205,-118,90,190,180,.35],
  [-245,260,-72,-66,-55,220,.08], [245,-105,-24,-22,220,48,.19],
  [-55,-290,24,22,-145,-220,.30], [300,55,72,66,220,-100,.41],
  [-180,205,118,-112,-190,155,.15], [145,290,118,-44,145,220,.26],
  [-315,-105,118,24,-225,-120,.37], [205,-265,118,90,165,-220,.48]
 ];
 const objects=products.slice(0,positions.length).map((p,i)=>{
  const [sx,sy,ex,ey,ox,oy,delay]=positions[i];
  const mx=Math.round((ox+ex)*.48),my=Math.round((oy+ey)*.48);
  return `<span class="brand-tech-object" style="--sx:${sx}px;--sy:${sy}px;--ex:${ex}px;--ey:${ey}px;--ox:${ox}px;--oy:${oy}px;--mx:${mx}px;--my:${my}px;--delay:${delay}s"><img src="${safe(p.image)}" alt="" loading="eager"></span>`;
 }).join("");
 const particles=Array.from({length:34},(_,i)=>{
  const x=(i*37+11)%100,y=(i*61+7)%100,size=2+(i%3),delay=(i%9)*-.7,duration=5+(i%6);
  return `<i class="brand-intro-particle" style="--px:${x}%;--py:${y}%;--ps:${size}px;--delay:${delay}s;--pd:${duration}s;--pd-x:${(i%2?1:-1)*(8+i%17)}px"></i>`;
 }).join("");
 return `<div class="brand-intro is-playing" aria-label="Nexio Tech brand animation">
  <div class="brand-intro-grid"></div><div class="brand-intro-vignette"></div>
  <div class="brand-intro-beam"></div><div class="brand-intro-glow"></div>
  <div class="brand-intro-core"></div>
  <div class="brand-intro-orbit brand-intro-orbit-a"></div><div class="brand-intro-orbit brand-intro-orbit-b"></div>
  <div class="brand-intro-particles">${particles}</div>
  <div class="brand-intro-objects">${objects}</div>
  <div class="brand-intro-lockup"><span class="brand-intro-n">N</span><span class="brand-intro-wordmark">exio Tech</span></div>
  <span class="brand-intro-caption">TECHNOLOGY IN MOTION</span>
 </div>`;
}


function startBrandIntroLoop(){
 if(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
 const cycle=()=>{
  const intro=document.querySelector(".brand-intro");
  if(!intro){window.setTimeout(cycle,500);return}
  window.setTimeout(()=>{
   if(document.querySelector(".brand-intro")!==intro){cycle();return}
   intro.classList.add("is-complete");
   window.setTimeout(()=>{
    if(document.querySelector(".brand-intro")===intro){
     const replay=intro.cloneNode(true);
     replay.classList.remove("is-complete");
     replay.classList.add("is-playing");
     intro.replaceWith(replay);
    }
    cycle();
   },1000);
  },9300);
 };
 cycle();
}

function ensureBackToTop(){
 let button=document.getElementById("back-to-top");
 if(!button){
  button=document.createElement("button");
  button.id="back-to-top";
  button.type="button";
  button.className="back-to-top";
  button.setAttribute("aria-label","Kthehu në krye");
  button.innerHTML='<span aria-hidden="true">↑</span>';
  button.addEventListener("click",()=>window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}));
  document.body.append(button);
  const update=()=>button.classList.toggle("is-visible",window.scrollY>520);
  window.addEventListener("scroll",update,{passive:true});
  update();
 }
}
function render(){
 ensureBackToTop();
 document.documentElement.lang=state.lang;
 state.route=routeFromHash();
 if(state.route.type==="admin"){updateSeo({title:"Admin | Nexio Tech",description:"Restricted Nexio Tech administration.",noindex:true});renderAdmin();return}
 updateSeo({title:state.lang==="sq"?"Nexio Tech | Teknologjia që të duhet":"Nexio Tech | Technology for work and business",description:state.lang==="sq"?"Teknologji për punë, biznes, shkolla, zyra dhe shtëpi.":"Technology for work, business, schools, offices and home."});
 if(state.route.type==="product"){const p=products.find(x=>x.id===state.route.id);if(p){renderProductPage(p);return}if(!state.catalogLoaded){app.innerHTML=`<main class="container" aria-live="polite"><p role="status">${state.lang==="sq"?"Duke ngarkuar produktin…":"Loading product…"}</p></main>`;return}go("#/");return}
 if(state.route.type==="category"){renderCategoryPage(state.route.id);return}
 const shown=visibleProducts();
 const categoryProducts=categories.filter(c=>products.some(p=>p.category===c.id));
 const recommendedPool=(state.recCategory==="all"?products.filter(p=>p.status!=="archived"&&(p.newArrival||p.featured)):products.filter(p=>p.status!=="archived"&&p.category===state.recCategory)).slice(0,20);
 const recommendedItems=recommendedPool.slice(state.recPage*5,(state.recPage+1)*5);
 const offerItems=products.filter(p=>p.status!=="archived"&&p.oldPrice).slice(0,12);
 const banner={eyebrow:state.lang==="sq"?"TEKNOLOGJI PËR ÇDO IDE":"TECHNOLOGY FOR EVERY IDEA",title:state.lang==="sq"?"Teknologjia e duhur. Për çdo mënyrë pune.":"The right technology. For every way you work.",text:state.lang==="sq"?"Nga dyqanet dhe zyrat te shkollat, klinikat dhe hapësirat e prodhimit — zbulo pajisjet që i japin punës më shumë mundësi.":"From retail and offices to schools, clinics and production spaces — discover technology that helps every team do more.",image:"https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=1800",filter:"all"};
 app.innerHTML=`<div class="announcement"><div class="container announcement-inner"><span>↗ ${t("shipping")}</span><strong>${t("notice")}</strong><span class="announcement-right">Prishtinë · Kosovë</span></div></div>
 <header class="site-header"><div class="header-main"><a class="brand-lockup" href="#"><span class="brand-symbol">N</span><span>NEXIO<span class="brand-accent">TECH</span></span></a><form class="search-box" id="search-form" role="search"><input id="search-input" value="${safe(state.query)}" placeholder="${t("search")}" aria-label="${t("search")}"><button aria-label="Search">⌕</button></form><div class="header-actions"><button class="header-action" data-action="wishlist"><span>♡<i class="counter">${state.saved.length}</i></span><small>${t("saved")}</small></button><button class="header-action" data-action="cart"><span>▣<i class="counter">${state.cart.reduce((s,x)=>s+x.qty,0)}</i></span><small>${t("cart")}</small></button><div class="language-switch"><button data-action="language" data-lang="sq" class="${state.lang==="sq"?"active":""}">SQ</button><span>/</span><button data-action="language" data-lang="en" class="${state.lang==="en"?"active":""}">EN</button></div></div></div><nav class="main-nav"><div class="container nav-inner"><a href="#categories">${state.lang==="sq"?"Kategoritë":"Categories"}</a><a href="#offers" data-action="offers">Outlet</a><a href="#recommended">${state.lang==="sq"?"Të rekomanduara":"Recommended"}</a><a href="#business">${state.lang==="sq"?"Për biznes":"For business"}</a></div></nav></header>
 <main>
 <section class="storefront-first" id="categories"><div class="container storefront-first-inner"><aside class="category-menu"><div class="category-menu-title"><span>☰</span>${state.lang==="sq"?"Eksploro kategoritë":"Explore categories"}</div>${[{id:"computers",icon:"▣",sq:"Kompjuterë & monitorë",en:"Computers & monitors"},{id:"phones",icon:"♧",sq:"Celularë & tableta",en:"Phones & tablets"},{id:"tv-photo",icon:"▧",sq:"TV, audio & foto",en:"TV, audio & photo"},{id:"gaming",icon:"⌘",sq:"Gaming",en:"Gaming"},{id:"smart",icon:"⌂",sq:"Smart home",en:"Smart home"},{id:"accessories",icon:"♬",sq:"Aksesorë",en:"Accessories"},{id:"components",icon:"◉",sq:"Pjesë për kompjuter",en:"PC components"}].map(c=>`<button class="category-menu-item" data-action="filter" data-id="${c.id}"><span class="category-menu-icon">${c.icon}</span><span>${c[state.lang]}</span><span class="category-chevron">›</span></button>`).join("")}</aside><div class="hero-stage hero-carousel"><div class="hero-showcase">${renderBrandIntro()}</div><div class="hero-editorial-copy"><h1>${banner.title}</h1></div></div></div></section>
 <section class="container shop-section editorial-section" id="recommended"><div class="shop-section-heading"><div><span class="section-kicker">01 — ${state.lang==="sq"?"ZGJEDHJE PËR TY":"CURATED FOR YOU"}</span><h2>${state.lang==="sq"?"Të rekomanduara":"Recommended"}</h2></div><div class="shop-heading-actions"><span class="section-note">${state.lang==="sq"?"Zgjedhje të përzgjedhura nga katalogu":"A considered selection from our catalogue"}</span><div class="rail-controls"><button data-action="recommend-prev" aria-label="Previous products" ${state.recPage===0?"disabled":""}>←</button><span>${state.recPage+1} / ${Math.max(1,Math.ceil(recommendedPool.length/5))}</span><button data-action="recommend-next" aria-label="Next products" ${state.recPage>=Math.ceil(recommendedPool.length/5)-1?"disabled":""}>→</button></div></div></div><div class="recommend-tabs"><button class="recommend-tab ${state.recCategory==="all"?"active":""}" data-action="recommend-tab" data-id="all">${state.lang==="sq"?"Për ty":"For you"}</button><button class="recommend-tab ${state.recCategory==="gaming"?"active":""}" data-action="recommend-tab" data-id="gaming">Gaming</button><button class="recommend-tab ${state.recCategory==="computers"?"active":""}" data-action="recommend-tab" data-id="computers">${state.lang==="sq"?"Kompjuter":"Computers"}</button><button class="recommend-tab ${state.recCategory==="office"?"active":""}" data-action="recommend-tab" data-id="office">${state.lang==="sq"?"Pajisje zyre":"Office"}</button><button class="recommend-tab ${state.recCategory==="audio"?"active":""}" data-action="recommend-tab" data-id="audio">${state.lang==="sq"?"Audio":"Audio"}</button><button class="recommend-tab ${state.recCategory==="tv-photo"?"active":""}" data-action="recommend-tab" data-id="tv-photo">TV</button></div><div class="product-rail-wrap"><div class="product-grid curated-grid" id="recommended-grid">${recommendedItems.map(productCard).join("")}</div></div></section>
 <section class="container shop-section offers-editorial" id="offers"><div class="shop-section-heading"><div><span class="section-kicker">02 — ${state.lang==="sq"?"OFERTA TË ZGJEDHURA":"SELECTED OFFERS"}</span><h2>${state.lang==="sq"?"Oferta":"Offers"}</h2></div><span class="section-note">${state.lang==="sq"?"Oferta që ia vlejnë vëmendjen":"Worth a closer look"}</span></div><div class="offers-layout"><div class="featured-offer">${offerItems[0]?productCard(offerItems[0]):""}<div class="featured-offer-caption"><span>${state.lang==="sq"?"OFERTA KRYESORE":"FEATURED OFFER"}</span><strong>${state.lang==="sq"?"Zgjedhja e javës":"The pick of the week"}</strong></div></div><div class="offer-window"><div class="offer-window-heading"><strong>${state.lang==="sq"?"Më shumë oferta":"More offers"}</strong><div class="offer-window-controls"><span>${state.lang==="sq"?"Zgjedhje ofertash":"Selected offers"}</span><button data-action="offer-prev" aria-label="Previous offers">←</button><button data-action="offer-next" aria-label="Next offers">→</button></div></div><div class="offer-track">${[...offerItems.slice(1,11),...offerItems.slice(1,11)].map(productCard).join("")}</div></div></div></section>
 <section class="container section-block all-products editorial-section" id="products" data-catalog-ready="${state.catalogLoaded ? "true" : "false"}"><div class="section-heading"><div><span class="section-kicker">03 — THE COLLECTION</span><h2>${state.lang==="sq"?"Të gjitha":"All products"}</h2><p>${state.lang==="sq"?"Katalogu ynë i plotë, i organizuar për t'u eksploruar lehtë.":"Our full catalogue, organised to make discovery effortless."}</p></div><span class="result-count">${String(shown.length).padStart(2,"0")} ${state.lang==="sq"?"PRODUKTE":"PRODUCTS"}</span></div><div class="filter-row"><button class="filter-chip ${state.filter==="all"?"active":""}" data-action="filter" data-id="all">${t("all")}</button>${categoryProducts.map(c=>`<button class="filter-chip ${state.filter===c.id?"active":""}" data-action="filter" data-id="${c.id}">${c[state.lang]}</button>`).join("")}</div><div class="catalogue-controls"><label>${state.lang==="sq"?"Brendi":"Brand"}<select id="catalog-brand"><option value="all">${state.lang==="sq"?"Të gjitha":"All brands"}</option>${[...new Set(products.map(p=>p.brand))].sort().map(b=>`<option value="${safe(b)}" ${state.brandFilter===b?"selected":""}>${safe(b)}</option>`).join("")}</select></label><label>${state.lang==="sq"?"Disponueshmëria":"Availability"}<select id="catalog-availability"><option value="all">${state.lang==="sq"?"Të gjitha":"All"}</option><option value="in_stock" ${state.availabilityFilter==="in_stock"?"selected":""}>${state.lang==="sq"?"Në stok":"In stock"}</option><option value="out_of_stock" ${state.availabilityFilter==="out_of_stock"?"selected":""}>${state.lang==="sq"?"Jashtë stokut":"Out of stock"}</option><option value="on_order" ${state.availabilityFilter==="on_order"?"selected":""}>${state.lang==="sq"?"Me porosi":"Available to order"}</option><option value="unknown" ${state.availabilityFilter==="unknown"?"selected":""}>${state.lang==="sq"?"E pakonfirmuar":"Unconfirmed"}</option></select></label><label>${state.lang==="sq"?"Çmimi nga (€)":"Min price (€)"}<input id="catalog-min-price" type="number" min="0" step=".01" value="${safe(state.minPrice)}"></label><label>${state.lang==="sq"?"Çmimi deri (€)":"Max price (€)"}<input id="catalog-max-price" type="number" min="0" step=".01" value="${safe(state.maxPrice)}"></label><label>${state.lang==="sq"?"Rendit":"Sort"}<select id="catalog-sort"><option value="featured" ${state.sortBy==="featured"?"selected":""}>${state.lang==="sq"?"Të rekomanduara":"Featured"}</option><option value="priceAsc" ${state.sortBy==="priceAsc"?"selected":""}>${state.lang==="sq"?"Çmimi: ulët–lartë":"Price: low to high"}</option><option value="priceDesc" ${state.sortBy==="priceDesc"?"selected":""}>${state.lang==="sq"?"Çmimi: lartë–ulët":"Price: high to low"}</option><option value="newest" ${state.sortBy==="newest"?"selected":""}>${state.lang==="sq"?"Më të rejat":"Newest"}</option><option value="discount" ${state.sortBy==="discount"?"selected":""}>${state.lang==="sq"?"Zbritja më e madhe":"Biggest discount"}</option></select></label><button class="filter-chip" data-action="clear-catalog-filters">${state.lang==="sq"?"Pastro filtrat":"Clear filters"}</button></div><div class="product-grid all-products-grid">${shown.slice(state.catalogPage*5,(state.catalogPage+1)*5).map(productCard).join("")}</div><div class="product-pagination">${Array.from({length:Math.ceil(shown.length/5)},(_,i)=>`<button class="page-button ${state.catalogPage===i?"active":""}" data-action="catalog-page" data-page="${i}">${i+1}</button>`).join("")}</div><p class="catalogue-note">${t("demo")}</p></section>
 <section class="container most-wanted"><div class="shop-section-heading"><div><span class="section-kicker">04 — ${state.lang==="sq"?"MË TË KËRKUARAT":"MOST WANTED"}</span><h2>${state.lang==="sq"?"Më të kërkuarat":"Most wanted"}</h2></div></div><div class="wanted-grid">${[{id:"computers",name:state.lang==="sq"?"Kompjuterë & laptopë":"Computers & laptops",desc:state.lang==="sq"?"Pajisje për punë, studim dhe krijimtari.":"Tools for work, study and creativity."},{id:"gaming",name:"Gaming",desc:state.lang==="sq"?"Pajisje për lojë pa kompromis.":"Gear for uncompromised play."},{id:"network",name:state.lang==="sq"?"Rrjet & Wi-Fi":"Networking & Wi-Fi",desc:state.lang==="sq"?"Lidhje e qëndrueshme për çdo hapësirë.":"Reliable connectivity for every space."}].map(x=>`<button class="wanted-card" data-action="filter" data-id="${x.id}"><span>${x.name}</span><small>${x.desc}</small><b>↗</b></button>`).join("")}</div></section>
 <section class="container brand-strip"><span class="brand-strip-label">${state.lang==="sq"?"BRANDE NË KATALOG":"BRANDS IN OUR CATALOGUE"}</span><div class="brand-logos">${["LENOVO","HP","DELL","LOGITECH","SAMSUNG","TP-LINK","ASUS","JBL"].map(x=>`<span>${x}</span>`).join("")}</div></section>
 <section class="container business-banner" id="business"><div><span class="eyebrow">${t("businessEyebrow")}</span><h2>${t("businessTitle")}</h2><p>${t("businessText")}</p><a class="button button-orange" href="mailto:info@nexiotech.com">${t("contactUs")} <span>→</span></a></div><div class="business-art" aria-hidden="true"><span>NX</span><i></i></div></section>
 <section class="container section-block" id="industries"><div class="section-heading"><div><span class="section-kicker">05 — SOLUTIONS BY INDUSTRY</span><h2>${t("industryTitle")}</h2><p>${t("industrySub")}</p></div></div><div class="industry-grid">${industrySolutions.map(s=>`<button class="industry-card ${state.industry===s.id?"selected":""}" data-action="industry" data-id="${s.id}"><span class="industry-icon">${s.icon}</span><span class="industry-copy"><strong>${s[state.lang]}</strong><small>${s[state.lang+"Text"]}</small></span><span class="industry-arrow">↗</span></button>`).join("")}</div></section>
 <section class="container section-block why-section"><div class="section-heading"><div><span class="section-kicker">06 — THE NEXIO WAY</span><h2>${t("whyTitle")}</h2><p>${t("whySub")}</p></div></div><div class="why-grid"><article><span>01</span><h3>${t("why1")}</h3><p>${t("why1sub")}</p></article><article><span>02</span><h3>${t("why2")}</h3><p>${t("why2sub")}</p></article><article><span>03</span><h3>${t("why3")}</h3><p>${t("why3sub")}</p></article></div></section>
 <section class="newsletter" id="business-cta"><div class="container newsletter-inner"><div><span class="section-kicker">NEXIO FOR BUSINESS</span><h2>${state.lang==="sq"?"Keni nevojë për pajisje për ekipin tuaj?":"Need equipment for your team?"}</h2></div><a class="button button-orange" href="#industries">${t("exploreIndustries")} <span>→</span></a></div></section></main>
 <footer class="site-footer" id="footer"><div class="container footer-grid"><div><a class="brand-lockup footer-brand" href="#"><span class="brand-symbol">N</span><span>NEXIO<span class="brand-accent">TECH</span></span></a><p>${t("footerText")}</p></div><div><h3>${t("shop")}</h3><a href="#categories">${t("navCategories")}</a><a href="#new-arrivals" data-action="new-arrivals">${t("navNew")}</a><a href="#offers" data-action="offers">${t("navOffers")}</a></div><div><h3>${t("customer")}</h3><a href="#business">${t("navBusiness")}</a><a href="mailto:info@nexiotech.com">${t("contact")}</a></div><div><h3>${t("contact")}</h3><p>${t("city")}<br><a href="mailto:info@nexiotech.com">info@nexiotech.com</a></p></div></div><div class="container footer-bottom"><span>© 2026 Nexio Tech</span><span>${t("demo")}</span></div></footer>${state.modal?renderModal():""}<div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}
function updateProductResults(){
 const shown=visibleProducts(),count=document.querySelector("#products .result-count"),grid=document.querySelector("#products .all-products-grid");
 if(!grid)return;
 if(count)count.textContent=`${String(shown.length).padStart(2,"0")} ${state.lang==="sq"?"PRODUKTE":"PRODUCTS"}`;
 grid.innerHTML=shown.length?shown.slice(state.catalogPage*5,(state.catalogPage+1)*5).map(productCard).join(""):`<div class="empty-state"><p>${t("noResults")}</p><button class="button button-dark button-small" data-action="reset-search">${t("clearFilters")}</button></div>`;
 document.querySelectorAll("#products .filter-chip").forEach(chip=>chip.classList.toggle("active",chip.dataset.id===state.filter));
 const pages=document.querySelector(".product-pagination");if(pages)pages.innerHTML=Array.from({length:Math.ceil(shown.length/5)},(_,i)=>`<button class="page-button ${state.catalogPage===i?"active":""}" data-action="catalog-page" data-page="${i}">${i+1}</button>`).join("");
}
function modalShell(content){return `<div class="modal-backdrop" data-action="backdrop"><section class="modal-panel" role="dialog" aria-modal="true"><button class="modal-close" data-action="close" aria-label="Close">×</button>${content}<button class="modal-dismiss" data-action="close">${t("close")}</button></section></div>`}
function quotePriceSummary(){
 const rows=state.cart.map(item=>{const p=products.find(x=>x.id===item.id);return p?{name:productName(p),qty:item.qty,price:p.price,total:p.price*item.qty}:null}).filter(Boolean);
 const total=rows.reduce((sum,row)=>sum+row.total,0);
 return `<div class="quote-price-lines">${rows.map(row=>`<p><span>${safe(row.name)} × ${row.qty}</span><strong>${money(row.total)}</strong></p>`).join("")}</div><div class="cart-total"><strong>${state.lang==="sq"?"Totali orientues":"Indicative total"}</strong><strong>${money(total)}</strong></div>`;
}
function renderModal(){const type=state.modal.type;if(type==="quote-success"){return modalShell(`<div class="quote-success"><span>✓</span><h2>${state.lang==="sq"?"Kërkesa u pranua":"Request received"}</h2><p>${state.lang==="sq"?"Referenca jote:":"Your reference:"} <strong>${safe(state.modal.reference)}</strong></p><p>${state.lang==="sq"?"Ekipi Nexio do të kontaktojë për konfirmim.":"The Nexio team will contact you to confirm the details."}</p></div>`)}if(type==="checkout"){return modalShell(`<h2>${state.lang==="sq"?"Dërgo kërkesën për ofertë":"Send quote request"}</h2><p>${state.lang==="sq"?"Plotëso të dhënat. Çmimet janë orientuese dhe verifikohen në momentin e dërgimit.":"Share your details. Prices are indicative and are checked again when you submit."}</p><div id="quote-price-summary">${quotePriceSummary()}</div><p id="quote-price-alert" role="alert" aria-live="polite"></p><form id="checkout-form" class="quote-request-form"><label>${state.lang==="sq"?"Emri dhe mbiemri":"Full name"}<input name="customerName" required minlength="2" maxlength="120" autocomplete="name"></label><label>Email<input name="email" type="email" required autocomplete="email"></label><label>${state.lang==="sq"?"Telefoni":"Phone"}<input name="phone" type="tel" required minlength="5" maxlength="40" autocomplete="tel"></label><label>${state.lang==="sq"?"Qyteti":"City"}<input name="city" required minlength="2" maxlength="100" autocomplete="address-level2"></label><label>${state.lang==="sq"?"Shënim (opsional)":"Note (optional)"}<textarea name="note" rows="3" maxlength="1500"></textarea></label><button class="button button-orange" type="submit">${state.lang==="sq"?"Dërgo kërkesën":"Submit request"}</button><small>${state.lang==="sq"?"Kjo nuk është pagesë dhe nuk krijon porosi të paguar.":"This is not a payment and does not create a paid order."}</small></form>`)}if(type==="details"){const p=products.find(x=>x.id===state.modal.id);if(!p)return modalShell(`<p>${t("noResults")}</p>`);return modalShell(`<div class="detail-layout"><div class="detail-visual"><img src="${safe(p.image)}" alt="${safe(productName(p))}"></div><div class="detail-content"><span class="product-brand">${safe(p.brand)}</span><h2>${safe(productName(p))}</h2><div class="detail-price-line"><strong class="detail-price">${money(p.price)}</strong>${p.oldPrice?`<del>${money(p.oldPrice)}</del><span class="detail-discount">-${Math.round((1-p.price/p.oldPrice)*100)}%</span>`:""}</div><p class="availability">${state.lang==="sq"?"Çmim orientues · verifiko para porosisë":"Indicative price · verify before ordering"}</p><p class="catalogue-note">${t("demo")}</p><div class="detail-actions"><button class="button button-orange" data-action="add" data-id="${p.id}">${state.lang==="sq"?"Shto në shportë":"Add to cart"}</button><button class="button button-dark" data-action="save" data-id="${p.id}">${state.lang==="sq"?"Ruaj produktin":"Save product"}</button></div><p class="detail-disclaimer">${state.lang==="sq"?"Specifikimet, stoku dhe kushtet e shitjes do të konfirmohen para porosisë.":"Specifications, stock and sale terms will be confirmed before ordering."}</p></div></div>`)}
 const items=type==="wishlist"?state.saved.map(id=>({...products.find(p=>p.id===id),qty:1})):state.cart.map(x=>({...products.find(p=>p.id===x.id),qty:x.qty})).filter(p=>p.id);const title=type==="wishlist"?t("saved"):t("cart");if(!items.length)return modalShell(`<h2>${title}</h2><p class="empty-state">${type==="wishlist"?t("emptySaved"):t("emptyCart")}</p>`);const total=state.cart.reduce((s,x)=>s+(products.find(p=>p.id===x.id)?.price??0)*x.qty,0);return modalShell(`<h2>${title}</h2><div class="modal-items">${items.map(p=>`<div class="modal-item"><img src="${safe(p.image)}" alt=""><div class="modal-item-info"><strong>${safe(productName(p))}</strong><small>${money(p.price)}</small></div>${type==="cart"?`<div class="quantity"><button data-action="quantity" data-id="${p.id}" data-delta="-1">−</button><span>${p.qty}</span><button data-action="quantity" data-id="${p.id}" data-delta="1">+</button></div>`:""}<button class="remove-button" data-action="remove-${type}" data-id="${p.id}">${t("remove")}</button></div>`).join("")}</div>${type==="cart"?`<div class="cart-total"><strong>${t("total")}</strong><strong>${money(total)}</strong></div><p class="catalogue-note">${t("checkoutNote")}</p><button class="button button-orange" data-action="checkout">${t("continue")}</button>`:""}`)}
function toast(message){const el=document.querySelector("#toast");if(!el)return;el.textContent=message;el.classList.add("visible");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("visible"),2200)}
function openModal(type,id=null){state.modal={type,id};render()}
function addToCart(id){const item=state.cart.find(x=>x.id===id);if(item){if(item.qty>=99){toast(state.lang==="sq"?"Maksimumi është 99 copë për produkt.":"Maximum quantity is 99 per product.");return}item.qty++}else state.cart.push({id,qty:1});persist();render();toast(t("added"))}
function handleAction(button){const {action,id,lang,delta}=button.dataset;
 if(action==="language"){state.lang=lang;render()}
 if(action==="admin-new"){state.adminEdit=null;render()}
 if(action==="admin-product-save"){const form=app.querySelector("#admin-product-form");if(form?.reportValidity())void handleAdminProductSubmit({target:form,preventDefault(){}})}
 if(action==="admin-cancel"){state.adminEdit=null;render()}
 if(action==="admin-edit"){state.adminEdit=id;render()}
 if(action==="admin-products-page"){state.adminProductPage=Math.max(0,Number(button.dataset.page)||0);renderAdmin()}
 if(action==="admin-request-note"){const row=state.adminRequests.find(item=>item.id===id);const note=window.prompt(state.lang==="sq"?"Shënim i brendshëm (vetëm për ekipin):":"Internal note (staff only):",row?.adminNote||"");if(note!==null){apiRequest("/api/admin/quote-requests/"+encodeURIComponent(id),{method:"PATCH",body:JSON.stringify({adminNote:note})}).then(async result=>{if(row)row.adminNote=result.adminNote;state.adminAuditLogs=await apiRequest("/api/admin/audit-log?limit=30");renderAdmin();toast(state.lang==="sq"?"Shënimi u ruajt.":"Internal note saved.")}).catch(error=>toast(error.message))}}
 if(action==="admin-toggle-status"){
  const product=products.find(x=>x.id===id);
  if(product){
   const status=product.status==="archived"?"active":"archived";
   apiRequest("/api/admin/products/"+encodeURIComponent(id),{method:"PUT",body:JSON.stringify({...product,status})})
    .then(async saved=>{products=products.map(x=>x.id===id?saved:x);state.adminAuditLogs=await apiRequest("/api/admin/audit-log?limit=30");if(state.adminEdit===id)state.adminEdit=null;renderAdmin();toast(status==="archived"?(state.lang==="sq"?"Produkti u arkivua.":"Product archived."):(state.lang==="sq"?"Produkti u rikthye.":"Product restored."));})
    .catch(error=>toast(error.message));
  }
 }
 if(action==="admin-delete"){const p=products.find(x=>x.id===id);if(p&&window.confirm(state.lang==="sq"?`A dëshiron ta fshish ${p.sq}?`:`Delete ${p.en}?`)){apiRequest(`/api/admin/products/${encodeURIComponent(id)}`,{method:"DELETE"}).then(async()=>{state.adminAuditLogs=await apiRequest("/api/admin/audit-log?limit=30");products=products.filter(x=>x.id!==id);state.cart=state.cart.filter(x=>x.id!==id);state.saved=state.saved.filter(x=>x!==id);persist();if(state.adminEdit===id)state.adminEdit=null;renderAdmin()}).catch(e=>toast(e.message))}}
 if(action==="admin-logout"){apiRequest("/api/auth/logout",{method:"POST"}).then(()=>{state.adminAuthenticated=false;state.adminEmail=null;state.csrfToken=null;state.adminRequests=[];state.adminEdit=null;products=seedProducts.map(p=>({...p,status:"active",stock:0}));renderAdmin()}).catch(e=>toast(e.message))}
 if(action==="admin-export"){const blob=new Blob([JSON.stringify(products,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="nexio-products.json";a.click();URL.revokeObjectURL(url)}
 if(action==="catalog-page"){state.catalogPage=Number(button.dataset.page);render();document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}
 if(action==="recommend-tab"){state.recCategory=id;state.recPage=0;render()}
 if(action==="recommend-prev"||action==="recommend-next"){const pool=(state.recCategory==="all"?products.filter(p=>p.newArrival||p.featured):products.filter(p=>p.category===state.recCategory)).slice(0,20);const pages=Math.max(1,Math.ceil(pool.length/5));state.recPage=Math.max(0,Math.min(pages-1,state.recPage+(action==="recommend-next"?1:-1)));render()}
 if(action==="offer-prev"||action==="offer-next"){const track=document.querySelector(".offer-track");if(track)track.style.animationDirection=action==="offer-next"?"normal":"reverse"}
 

 if(action==="hero-prev"||action==="hero-next"){setHeroSlide(state.heroSlide+(action==="hero-next"?1:-1))}
 if(action==="banner-shop"){state.filter="all";state.mode=null;state.industry=null;state.catalogPage=0;go("#/");document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}
 if(action==="filter"){if(id!=="all"){go("#/category/"+encodeURIComponent(id));return}state.catalogPage=0;state.filter="all";state.industry=null;state.mode=null;go("#/");document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}
 if(action==="clear-catalog-filters"){state.brandFilter="all";state.availabilityFilter="all";state.minPrice="";state.maxPrice="";state.sortBy="featured";state.catalogPage=0;render()}
 if(action==="industry"){const sol=industrySolutions.find(x=>x.id===id);if(sol?.categories?.[0])go("#/category/"+encodeURIComponent(sol.categories[0]))}
 if(action==="reset-search"){state.catalogPage=0;state.industry=null;state.filter="all";state.mode=null;state.query="";render();document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}
 if(action==="offers"||action==="new-arrivals"){state.catalogPage=0;state.mode=action==="offers"?"offers":"new";state.industry=null;state.filter="all";render();document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}
 if(action==="show-all"){state.catalogPage=0;state.mode=null;state.filter="all";state.industry=null;render();document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}
 if(action==="add")addToCart(id);
 if(action==="save"){state.saved=state.saved.includes(id)?state.saved.filter(x=>x!==id):[...state.saved,id];persist();render()}
 if(action==="details")go("#/product/"+encodeURIComponent(id));
 if(["cart","wishlist"].includes(action))openModal(action);
 if(action==="close"||action==="backdrop"){state.modal=null;render()}
 if(action==="remove-cart"){state.cart=state.cart.filter(x=>x.id!==id);persist();render()}
 if(action==="remove-wishlist"){state.saved=state.saved.filter(x=>x!==id);persist();render()}
 if(action==="quantity"){const item=state.cart.find(x=>x.id===id);if(item){const next=item.qty+Number(delta);if(next>99){toast(state.lang==="sq"?"Maksimumi është 99 copë për produkt.":"Maximum quantity is 99 per product.");return}item.qty=next}state.cart=state.cart.filter(x=>x.qty>0);persist();render()}
 if(action==="checkout"){state.modal={type:"checkout"};render()}
}
app.addEventListener("click",event=>{
 const productLink=event.target.closest("a.product-title-link, a.product-open");
 if(productLink){
  const match=productLink.pathname.match(/^\/product\/([^/]+)$/);
  if(match){event.preventDefault();go("#/product/"+decodeURIComponent(match[1]));return;}
 }
 const button=event.target.closest("[data-action]");
 if(button&&["admin-requests-prev","admin-requests-next"].includes(button.dataset.action)){
  event.preventDefault();state.adminRequestOffset=Math.max(0,state.adminRequestOffset+(button.dataset.action==="admin-requests-next"?1:-1)*state.adminRequestLimit);
  loadAdminRequests().then(renderAdmin).catch(error=>toast(error.message));return;
 }
 if(button){if(button.dataset.action==="backdrop"&&button!==event.target)return;event.preventDefault();handleAction(button)}
});
app.addEventListener("change",event=>{
 if(["catalog-brand","catalog-availability","catalog-sort","catalog-min-price","catalog-max-price"].includes(event.target.id)){const map={"catalog-brand":"brandFilter","catalog-availability":"availabilityFilter","catalog-sort":"sortBy","catalog-min-price":"minPrice","catalog-max-price":"maxPrice"};state[map[event.target.id]]=event.target.value;state.catalogPage=0;updateProductResults();return;}
 const filter=event.target.closest("#admin-request-filter");
 if(filter){state.adminRequestStatus=filter.value;state.adminRequestOffset=0;loadAdminRequests().then(renderAdmin).catch(error=>toast(error.message));return;}
 const select=event.target.closest("[data-request-status]");
 if(!select)return;
 const {id}=select.dataset,status=select.value;
 apiRequest("/api/admin/quote-requests/"+encodeURIComponent(id),{method:"PATCH",body:JSON.stringify({status})})
  .then(async()=>{const row=state.adminRequests.find(x=>x.id===id);if(row)row.status=status;state.adminAuditLogs=await apiRequest("/api/admin/audit-log?limit=30");renderAdmin();toast(state.lang==="sq"?"Statusi u përditësua.":"Request status updated.")})
  .catch(error=>{toast(error.message);renderAdmin()});
});
document.addEventListener("submit",event=>{
 if(event.target instanceof HTMLFormElement && event.target.id==="admin-product-form"){
  event.preventDefault();
  event.stopImmediatePropagation();
  void handleAdminProductSubmit(event);
 }
},true);
document.addEventListener("submit",async event=>{
 if(event.target.id==="admin-product-form"){
  event.preventDefault();
  return;
 }else if(event.target.id==="admin-request-search-form"){
  event.preventDefault();state.adminRequestQuery=String(new FormData(event.target).get("q")||"").trim();state.adminRequestOffset=0;
  try{await loadAdminRequests();renderAdmin();}catch(error){toast(error.message);}
 }else if(event.target.id==="admin-login-form"){
  event.preventDefault();const form=event.target,fd=new FormData(form);
  const error=document.querySelector("#admin-login-error");if(error)error.textContent="";
  try{const auth=await apiRequest("/api/auth/login",{method:"POST",body:JSON.stringify({email:fd.get("email"),password:fd.get("password")})});state.adminAuthenticated=true;state.adminEmail=auth.email;state.csrfToken=auth.csrfToken;products=await apiRequest("/api/admin/products");await loadAdminRequests();state.adminEdit=null;renderAdmin();}
  catch(e){if(error)error.textContent=e.message;}
 }else if(event.target.id==="checkout-form"){
  event.preventDefault();const form=event.target,fd=new FormData(form),submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
  try{
   const result=await apiRequest("/api/quote-requests",{method:"POST",body:JSON.stringify({customerName:fd.get("customerName"),email:fd.get("email"),phone:fd.get("phone"),city:fd.get("city"),note:fd.get("note"),items:state.cart.map(x=>({id:x.id,qty:x.qty,expectedUnitPrice:products.find(p=>p.id===x.id)?.price}))})});
   state.cart=[];persist();state.modal={type:"quote-success",reference:result.reference};render();toast(state.lang==="sq"?"Kërkesa u dërgua.":"Request submitted.");
  }catch(e){
   if(Array.isArray(e.data?.priceChanges)&&e.data.priceChanges.length){
    for(const change of e.data.priceChanges){const product=products.find(p=>p.id===change.id);if(product)product.price=change.currentPrice;}
    const alert=document.querySelector("#quote-price-alert");
    if(alert){const details=e.data.priceChanges.map(change=>`${state.lang==="sq"?change.nameSq:change.nameEn}: ${money(change.previousPrice)} → ${money(change.currentPrice)}`);alert.textContent=(state.lang==="sq"?"Çmimet kanë ndryshuar. Kontrollo çmimet e reja dhe dërgo përsëri. ":"Prices changed. Review the updated prices and submit again. ")+details.join("; ");}
    const summary=document.querySelector("#quote-price-summary");if(summary)summary.innerHTML=quotePriceSummary();
   }else toast(e.message);
   if(submit)submit.disabled=false;
  }
 }else if(event.target.id==="search-form"){event.preventDefault();state.query=document.querySelector("#search-input").value.trim();render();document.querySelector("#products")?.scrollIntoView({behavior:"smooth"});}
},true);
app.addEventListener("input",event=>{if(event.target.id==="admin-search"){state.adminQuery=event.target.value;state.adminProductPage=0;const cursor=event.target.selectionStart;const page=renderAdminPage({products,categories,lang:state.lang,editingId:state.adminEdit,query:state.adminQuery,authenticated:state.adminAuthenticated,user:state.adminEmail,requests:state.adminRequests,requestTotal:state.adminRequestTotal,requestQuery:state.adminRequestQuery,requestStatus:state.adminRequestStatus,requestOffset:state.adminRequestOffset,requestLimit:state.adminRequestLimit,productPage:state.adminProductPage,productLimit:state.adminProductLimit,auditLogs:state.adminAuditLogs});app.innerHTML=page;const input=document.querySelector("#admin-search");input?.focus();input?.setSelectionRange(cursor,cursor)}else if(event.target.id==="search-input"){state.query=event.target.value;state.catalogPage=0;updateProductResults()}});
render();
loadPublicProducts().then(()=>{if(routeFromHash().type!=="admin")render();});
startBrandIntroLoop();

let sectionRevealObserver;
const revealTargets=()=>{const targets=app.querySelectorAll(".benefit,.section-heading,.category-tile,.product-card,.business-banner,.industry-card,.why-grid article,.newsletter-inner");if(!("IntersectionObserver" in window)||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;document.documentElement.classList.add("reveal-ready");if(!sectionRevealObserver)sectionRevealObserver=new IntersectionObserver((entries,observer)=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("is-visible");observer.unobserve(entry.target)}}),{threshold:.12,rootMargin:"0px 0px -35px 0px"});targets.forEach((target,index)=>{target.classList.add("reveal-item");target.style.transitionDelay=`${Math.min(index%6,5)*45}ms`;if(!target.classList.contains("is-visible"))sectionRevealObserver.observe(target)})};
const revealObserver=new MutationObserver(revealTargets);revealObserver.observe(app,{childList:true,subtree:true});revealTargets();
app.addEventListener("pointermove",event=>{const card=event.target.closest(".product-card");if(!card||event.pointerType!=="mouse")return;const bounds=card.getBoundingClientRect();const x=(event.clientX-bounds.left)/bounds.width-.5;const y=(event.clientY-bounds.top)/bounds.height-.5;card.style.setProperty("--tilt-x",`${x*1.2}deg`);card.style.setProperty("--tilt-y",`${y*-1.2}deg`)});
app.addEventListener("pointerout",event=>{const card=event.target.closest(".product-card");if(card&&!card.contains(event.relatedTarget)){card.style.setProperty("--tilt-x","0deg");card.style.setProperty("--tilt-y","0deg")}});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&state.modal){state.modal=null;render()}});

window.addEventListener("hashchange",()=>{state.route=routeFromHash();if(state.route.type==="admin")state.adminReady=false;window.scrollTo({top:0,left:0,behavior:"instant"});render()});
window.addEventListener("popstate",()=>{state.route=routeFromHash();window.scrollTo({top:0,left:0,behavior:"instant"});render()});
function setHeroSlide(n){state.heroSlide=(n+3)%3;document.querySelectorAll("[data-hero-slide]").forEach((x,i)=>x.classList.toggle("is-active",i===state.heroSlide));const el=document.querySelector(".hero-slide-count");if(el)el.textContent=`0${state.heroSlide+1} / 03`}

