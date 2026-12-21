// Stand-ins for native modules that don't exist when Jest runs in Node.
// Factories run once per module registry, so each `jest.isolateModules`
// call (see tests/helpers.ts) gets a fresh database and secure store.

// Runs the app's SQL on a real in-memory SQLite database, exposing the
// subset of the expo-sqlite sync API that src/db/db.ts uses.
// Reopening the same name returns the same database, as on a phone, so a test
// can set up an old-style database before src/db/db.ts migrates it.
jest.mock("expo-sqlite", () => {
  const Database = require("better-sqlite3");
  const databases = new Map<string, unknown>();

  return {
    openDatabaseSync: (name: string) => {
      if (databases.has(name)) return databases.get(name);
      const db = new Database(":memory:");

      const wrapper = {
        execSync: (sql: string) => db.exec(sql),
        getAllSync: (sql: string, params: unknown[] = []) =>
          db.prepare(sql).all(params),
        getFirstSync: (sql: string, params: unknown[] = []) =>
          db.prepare(sql).get(params) ?? null,
        runSync: (sql: string, params: unknown[] = []) => {
          const result = db.prepare(sql).run(params);
          // expo-sqlite spells it lastInsertRowId; better-sqlite3 uses lastInsertRowid.
          return {
            changes: result.changes,
            lastInsertRowId: Number(result.lastInsertRowid),
          };
        },
        withTransactionSync: (task: () => void) => db.transaction(task)(),
      };
      databases.set(name, wrapper);
      return wrapper;
    },
  };
});

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();

  return {
    getItemAsync: async (key: string) => store.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      store.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      store.delete(key);
    },
  };
});
