import Database from "better-sqlite3";
import { chmod, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileAsync=promisify(execFile);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const dataDir=path.resolve(process.env.DATA_DIR||path.join(root,"data"));
const uploadDir=path.resolve(process.env.UPLOAD_DIR||path.join(root,"public","uploads"));
const outputRoot=path.resolve(process.argv[2]||path.join(os.tmpdir(),"nexio-backups"));
const sourceDb=path.join(dataDir,"nexio.sqlite");
const timestamp=new Date().toISOString().replace(/[:.]/g,"-");
const backupDir=path.join(outputRoot,"nexio-backup-"+timestamp);

function assertInside(child,parent){
 const relative=path.relative(parent,child);
 return relative===""||(!relative.startsWith(".."+path.sep)&&relative!==".."&&!path.isAbsolute(relative));
}
function assertIntegrity(db,label){
 const result=db.pragma("integrity_check");
 if(result.length!==1||result[0].integrity_check!=="ok")throw new Error(label+" failed SQLite integrity_check: "+JSON.stringify(result));
}
let source;
try{
 await mkdir(outputRoot,{recursive:true});
 if(assertInside(backupDir,uploadDir))throw new Error("Backup destination must not be inside the uploads directory.");
 await mkdir(backupDir,{recursive:false,mode:0o700});
 source=new Database(sourceDb,{readonly:true,fileMustExist:true});
 assertIntegrity(source,"Source database");
 const databaseFile=path.join(backupDir,"nexio.sqlite");
 await source.backup(databaseFile);
 await chmod(databaseFile,0o600);
 source.close();source=null;
 const verification=new Database(databaseFile,{readonly:true,fileMustExist:true});
 assertIntegrity(verification,"Backup database");
 verification.close();
 const uploadsFile=path.join(backupDir,"uploads.tar.gz");
 await execFileAsync("tar",["-czf",uploadsFile,"-C",uploadDir,"."]);
 await execFileAsync("tar",["-tzf",uploadsFile]);
 await chmod(uploadsFile,0o600);
 const [databaseStats,uploadsStats]=await Promise.all([stat(databaseFile),stat(uploadsFile)]);
 const manifest={
  generatedAt:new Date().toISOString(),
  database:"nexio.sqlite",
  uploads:"uploads.tar.gz",
  databaseBytes:databaseStats.size,
  uploadsArchiveBytes:uploadsStats.size,
  sqliteIntegrity:"ok"
 };
 await writeFile(path.join(backupDir,"manifest.json"),JSON.stringify(manifest,null,2)+"\n",{flag:"wx",mode:0o600});
 console.log("Backup completed and verified: "+backupDir);
}catch(error){
 source?.close();
 await rm(backupDir,{recursive:true,force:true}).catch(()=>{});
 console.error("Backup failed:",error.message);
 process.exitCode=1;
}
