import "dotenv/config";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const dataDir=path.resolve(process.env.DATA_DIR||"data");
await mkdir(dataDir,{recursive:true});
const db=new Database(path.join(dataDir,"nexio.sqlite"));
db.exec("CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT NOT NULL UNIQUE,passwordHash TEXT NOT NULL,createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
const rl=createInterface({input,output});
try{
 const email=(await rl.question("Admin email: ")).trim().toLowerCase();
 const password=await rl.question("Admin password (minimum 14 characters): ");
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<14)throw new Error("Invalid email or password is shorter than 14 characters.");
 const hash=await bcrypt.hash(password,12);
 db.prepare("INSERT INTO admins(email,passwordHash) VALUES(?,?)").run(email,hash);
 console.log("Admin account created.");
}finally{rl.close();db.close();}
