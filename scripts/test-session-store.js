import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { BetterSqliteSessionStore } from "../server/session-store.js";

const db = new Database(":memory:");
db.exec("CREATE TABLE sessions (sid TEXT PRIMARY KEY, expired INTEGER, sess TEXT NOT NULL)");
const store = new BetterSqliteSessionStore(db);
const call = (method, ...args) => new Promise((resolve, reject) => {
  store[method](...args, (error, value) => error ? reject(error) : resolve(value));
});

try {
  const session = { adminId: 7, cookie: { expires: new Date(Date.now() + 60_000), maxAge: 60_000 } };
  await call("set", "session-1", session);
  const stored = await call("get", "session-1");
  assert.equal(stored.adminId, 7);
  assert.equal(new Date(stored.cookie.expires).getTime(), session.cookie.expires.getTime());

  const touched = { ...session, cookie: { ...session.cookie, expires: new Date(Date.now() + 120_000) } };
  await call("touch", "session-1", touched);
  const touchedStored = await call("get", "session-1");
  assert.equal(touchedStored.adminId, 7);

  db.prepare("INSERT INTO sessions(sid, expired, sess) VALUES(?, ?, ?)").run(
    "expired-session", Date.now() - 1000, JSON.stringify(session)
  );
  assert.equal(await call("get", "expired-session"), null);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sessions WHERE sid='expired-session'").get().count, 0);

  await call("destroy", "session-1");
  assert.equal(await call("get", "session-1"), null);
  console.log("SQLite session store test passed: set/get, touch, expiry and destroy.");
} finally {
  db.close();
}
