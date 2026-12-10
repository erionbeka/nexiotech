import "dotenv/config";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir=path.dirname(fileURLToPath(import.meta.url));
const projectRoot=path.resolve(scriptDir,"..");
const dataDir=path.resolve(projectRoot,process.env.DATA_DIR||"data");
await mkdir(dataDir,{recursive:true});
const db=new Database(path.join(dataDir,"nexio.sqlite"));
db.exec("CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT NOT NULL UNIQUE,passwordHash TEXT NOT NULL,createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
const nonInteractive=process.argv.includes("--non-interactive");
const rl=nonInteractive?null:createInterface({input,output});
try{
 const email=(nonInteractive?process.env.NEXIO_ADMIN_EMAIL||"":await rl.question("Admin email: ")).trim().toLowerCase();
 const password=nonInteractive?process.env.NEXIO_ADMIN_PASSWORD||"":await rl.question("Admin password (minimum 14 characters): ");
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<14)throw new Error("Invalid email or password is shorter than 14 characters.");
 const hash=await bcrypt.hash(password,12);
 const existing=db.prepare("SELECT id FROM admins WHERE email=?").get(email);
 db.prepare("INSERT INTO admins(email,passwordHash) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET passwordHash=excluded.passwordHash").run(email,hash);
 console.log(existing?"Existing admin password updated.":"Admin account created.");
 console.log(`Database: ${path.join(dataDir,"nexio.sqlite")}`);
}finally{rl?.close();db.close();}
