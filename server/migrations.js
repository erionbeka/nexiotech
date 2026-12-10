const migrations = [
  {
    version: 1,
    name: "baseline_schema_and_additive_columns",
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY, brand TEXT NOT NULL, category TEXT NOT NULL,
          sq TEXT NOT NULL, en TEXT NOT NULL, price REAL NOT NULL CHECK(price >= 0),
          oldPrice REAL, image TEXT NOT NULL, label TEXT DEFAULT '', featured INTEGER DEFAULT 0,
          newArrival INTEGER DEFAULT 0, status TEXT NOT NULL DEFAULT 'active',
          stock INTEGER NOT NULL DEFAULT 0, descriptionSq TEXT DEFAULT '', descriptionEn TEXT DEFAULT '',
          createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS admins (
          id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE,
          passwordHash TEXT NOT NULL, createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS quote_requests (
          id TEXT PRIMARY KEY, customerName TEXT NOT NULL, email TEXT NOT NULL,
          phone TEXT NOT NULL, city TEXT NOT NULL, note TEXT DEFAULT '',
          itemsJson TEXT NOT NULL, total REAL NOT NULL,
          status TEXT NOT NULL DEFAULT 'new',
          createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      const ensureColumn = (table, column, definition) => {
        const columns = db.prepare(`PRAGMA table_info(${table})`).all();
        if (!columns.some(item => item.name === column)) {
          db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
        }
      };

      // Databases created by earlier app versions predate explicit schema versions.
      // Preserve their rows and add only fields that were introduced later.
      for (const [column, definition] of [
        ["oldPrice", "REAL"], ["label", "TEXT DEFAULT ''"], ["featured", "INTEGER DEFAULT 0"],
        ["newArrival", "INTEGER DEFAULT 0"], ["status", "TEXT NOT NULL DEFAULT 'active'"],
        ["stock", "INTEGER NOT NULL DEFAULT 0"], ["descriptionSq", "TEXT DEFAULT ''"],
        ["descriptionEn", "TEXT DEFAULT ''"], ["createdAt", "TEXT NOT NULL DEFAULT ''"],
        ["updatedAt", "TEXT NOT NULL DEFAULT ''"]
      ]) ensureColumn("products", column, definition);

      for (const [column, definition] of [
        ["note", "TEXT DEFAULT ''"], ["status", "TEXT NOT NULL DEFAULT 'new'"],
        ["createdAt", "TEXT NOT NULL DEFAULT ''"],
        ["updatedAt", "TEXT NOT NULL DEFAULT ''"]
      ]) ensureColumn("quote_requests", column, definition);
      db.exec("UPDATE products SET createdAt = CURRENT_TIMESTAMP WHERE createdAt IS NULL OR createdAt = ''");
      db.exec("UPDATE products SET updatedAt = createdAt WHERE updatedAt IS NULL OR updatedAt = ''");
      db.exec("UPDATE quote_requests SET createdAt = CURRENT_TIMESTAMP WHERE createdAt IS NULL OR createdAt = ''");
      db.exec("UPDATE quote_requests SET updatedAt = createdAt WHERE updatedAt IS NULL OR updatedAt = ''");
    }
  },
  {
    version: 2,
    name: "move_sessions_into_primary_database",
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS sessions (
          sid TEXT PRIMARY KEY, expired INTEGER, sess TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS sessions_expired_idx ON sessions(expired);
      `);
    }
  }
  ,
  {
    version: 3,
    name: "product_specs_availability_terms_and_audit_log",
    up(db) {
      const ensureColumn = (table, column, definition) => {
        const columns = db.prepare(`PRAGMA table_info(${table})`).all();
        if (!columns.some(item => item.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      };
      ensureColumn("products", "specsJson", "TEXT NOT NULL DEFAULT '{}'");
      ensureColumn("products", "availability", "TEXT NOT NULL DEFAULT 'unknown'");
      ensureColumn("products", "warrantyText", "TEXT NOT NULL DEFAULT ''");
      ensureColumn("products", "deliveryText", "TEXT NOT NULL DEFAULT ''");
      db.exec(`
        CREATE TABLE IF NOT EXISTS admin_audit_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          adminId INTEGER,
          adminEmail TEXT NOT NULL,
          action TEXT NOT NULL,
          entityType TEXT NOT NULL,
          entityId TEXT NOT NULL,
          summary TEXT NOT NULL DEFAULT '',
          createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS admin_audit_created_idx ON admin_audit_log(createdAt DESC, id DESC);
      `);
    }
  },
  {
    version: 4,
    name: "internal_quote_notes",
    up(db) {
      const columns=db.prepare("PRAGMA table_info(quote_requests)").all();
      if(!columns.some(column=>column.name==="adminNote"))db.exec("ALTER TABLE quote_requests ADD COLUMN adminNote TEXT NOT NULL DEFAULT ''");
    }
  }

];

export function runMigrations(db) {
  const currentVersion = db.pragma("user_version", { simple: true });
  const latestVersion = migrations.at(-1)?.version ?? 0;
  if (currentVersion > latestVersion) {
    throw new Error(`Database schema version ${currentVersion} is newer than this application supports (latest ${latestVersion}).`);
  }

  for (const migration of migrations) {
    if (migration.version <= currentVersion) continue;
    const apply = db.transaction(() => {
      migration.up(db);
      db.pragma(`user_version = ${migration.version}`);
    });
    apply();
    console.info(`Applied database migration ${migration.version}: ${migration.name}`);
  }
}
