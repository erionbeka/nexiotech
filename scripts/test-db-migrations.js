import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { runMigrations } from "../server/migrations.js";

const db = new Database(":memory:");
const freshDb = new Database(":memory:");
try {
  runMigrations(freshDb);
  assert.equal(freshDb.pragma("user_version", { simple: true }), 4);
  assert.equal(freshDb.prepare("SELECT COUNT(*) AS count FROM products").get().count, 0);
  assert.ok(freshDb.prepare("PRAGMA table_info(products)").all().some(column => column.name === "updatedAt"));
  assert.ok(freshDb.prepare("PRAGMA table_info(sessions)").all().some(column => column.name === "sid"));
  for (const column of ["specsJson","availability","warrantyText","deliveryText"]) assert.ok(freshDb.prepare("PRAGMA table_info(products)").all().some(item => item.name === column));
  assert.ok(freshDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='admin_audit_log'").get());
  assert.ok(freshDb.prepare("PRAGMA table_info(quote_requests)").all().some(column => column.name === "adminNote"));
  freshDb.close();

  db.exec(`
    CREATE TABLE products (
      id TEXT PRIMARY KEY, brand TEXT NOT NULL, category TEXT NOT NULL,
      sq TEXT NOT NULL, en TEXT NOT NULL, price REAL NOT NULL,
      image TEXT NOT NULL
    );
    CREATE TABLE admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE,
      passwordHash TEXT NOT NULL
    );
    CREATE TABLE quote_requests (
      id TEXT PRIMARY KEY, customerName TEXT NOT NULL, email TEXT NOT NULL,
      phone TEXT NOT NULL, city TEXT NOT NULL, itemsJson TEXT NOT NULL, total REAL NOT NULL
    );
    INSERT INTO products(id,brand,category,sq,en,price,image)
      VALUES('legacy-1','Legacy brand','laptops','Produkt i vjeter','Legacy product',100,'https://example.com/legacy.png');
    INSERT INTO quote_requests(id,customerName,email,phone,city,itemsJson,total)
      VALUES('quote-1','Customer','customer@example.com','123456','Prishtina','[]',100);
    INSERT INTO admins(email,passwordHash) VALUES('admin@example.com','hash');
  `);

  runMigrations(db);
  assert.equal(db.pragma("user_version", { simple: true }), 4);
  const product = db.prepare("SELECT * FROM products WHERE id='legacy-1'").get();
  assert.equal(product.brand, "Legacy brand");
  assert.equal(product.status, "active");
  assert.equal(product.stock, 0);
  assert.equal(product.descriptionSq, "");
  assert.equal(product.specsJson, "{}");
  assert.equal(product.availability, "unknown");
  assert.equal(product.warrantyText, "");
  assert.equal(product.deliveryText, "");
  const request = db.prepare("SELECT * FROM quote_requests WHERE id='quote-1'").get();
  assert.equal(request.customerName, "Customer");
  assert.equal(request.status, "new");
  assert.equal(request.note, "");
  assert.equal(request.adminNote, "");
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM admins").get().count, 1);
  assert.ok(db.prepare("PRAGMA table_info(sessions)").all().some(column => column.name === "sid"));

  runMigrations(db);
  assert.equal(db.pragma("user_version", { simple: true }), 4);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM products").get().count, 1);
  assert.throws(() => {
    db.pragma("user_version = 99");
    runMigrations(db);
  }, /newer than this application supports/);
  console.log("Database migration regression test passed: legacy rows preserved, defaults applied, repeat run safe, future versions rejected.");
} finally {
  db.close();
  if (freshDb.open) freshDb.close();
}
