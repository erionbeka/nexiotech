import session from "express-session";

const DEFAULT_TTL_MS = 8 * 60 * 60 * 1000;

function expiryFor(sess) {
  const expires = sess?.cookie?.expires;
  if (expires) {
    const timestamp = new Date(expires).getTime();
    if (Number.isFinite(timestamp)) return timestamp;
  }
  const maxAge = Number(sess?.cookie?.maxAge);
  return Date.now() + (Number.isFinite(maxAge) && maxAge > 0 ? maxAge : DEFAULT_TTL_MS);
}

export class BetterSqliteSessionStore extends session.Store {
  constructor(db) {
    super();
    this.db = db;
    this.readSession = db.prepare("SELECT sess, expired FROM sessions WHERE sid=?");
    this.writeSession = db.prepare(`
      INSERT INTO sessions(sid, expired, sess) VALUES(?, ?, ?)
      ON CONFLICT(sid) DO UPDATE SET expired=excluded.expired, sess=excluded.sess
    `);
    this.deleteSession = db.prepare("DELETE FROM sessions WHERE sid=?");
    this.touchSession = db.prepare("UPDATE sessions SET expired=? WHERE sid=?");
    this.pruneSessions = db.prepare("DELETE FROM sessions WHERE expired <= ?");
    this.writeCount = 0;
  }

  get(sid, callback) {
    try {
      const row = this.readSession.get(sid);
      if (!row) return callback(null, null);
      if (row.expired != null && row.expired <= Date.now()) {
        this.deleteSession.run(sid);
        return callback(null, null);
      }
      callback(null, JSON.parse(row.sess));
    } catch (error) {
      callback(error);
    }
  }

  set(sid, sess, callback) {
    try {
      this.writeSession.run(sid, expiryFor(sess), JSON.stringify(sess));
      if (++this.writeCount % 100 === 0) this.pruneSessions.run(Date.now());
      callback?.(null);
    } catch (error) {
      callback?.(error);
    }
  }

  touch(sid, sess, callback) {
    try {
      this.touchSession.run(expiryFor(sess), sid);
      callback?.(null);
    } catch (error) {
      callback?.(error);
    }
  }

  destroy(sid, callback) {
    try {
      this.deleteSession.run(sid);
      callback?.(null);
    } catch (error) {
      callback?.(error);
    }
  }
}
