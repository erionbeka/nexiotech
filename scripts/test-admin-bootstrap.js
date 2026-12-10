import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const script=path.join(projectRoot,"scripts","create-admin.js");
const tempDir=mkdtempSync(path.join(os.tmpdir(),"nexio-admin-bootstrap-"));
const email="bootstrap-test@example.test";
const firstPassword="first-ci-password-12345";
const secondPassword="second-ci-password-67890";

function run(password){
 const result=spawnSync(process.execPath,[script,"--non-interactive"],{
  cwd:os.tmpdir(),
  env:{...process.env,DATA_DIR:tempDir,NEXIO_ADMIN_EMAIL:email,NEXIO_ADMIN_PASSWORD:password},
  encoding:"utf8"
 });
 assert.equal(result.status,0,result.stderr||result.stdout);
 assert.match(result.stdout,/Database:/);
 return result.stdout;
}

try{
 assert.match(run(firstPassword),/Admin account created\./);
 assert.match(run(secondPassword),/Existing admin password updated\./);
 const db=new Database(path.join(tempDir,"nexio.sqlite"),{readonly:true});
 try{
  const rows=db.prepare("SELECT id,email,passwordHash FROM admins").all();
  assert.equal(rows.length,1,"Repeated bootstrap must not create duplicate admin records.");
  assert.equal(rows[0].email,email);
  assert.equal(await bcrypt.compare(secondPassword,rows[0].passwordHash),true,"Existing admin password was not updated.");
  assert.equal(await bcrypt.compare(firstPassword,rows[0].passwordHash),false,"Previous admin password unexpectedly remains valid.");
 }finally{db.close();}
 console.log("Admin bootstrap regression test passed: create, repeat/reset and password verification.");
}finally{rmSync(tempDir,{recursive:true,force:true});}
