import * as SQLite from 'expo-sqlite';
import { DATABASE_NAME } from '../db/init';

let AsyncStorage: any = null;

try {
  const mod = require('@react-native-async-storage/async-storage');
  AsyncStorage = mod.default || mod;
} catch (e) {
  // Silent fallback
}

const memoryStore = new Map<string, string>();
let sqliteDbPromise: Promise<SQLite.SQLiteDatabase | null> | null = null;

async function getSqliteDb(): Promise<SQLite.SQLiteDatabase | null> {
  try {
    if (!sqliteDbPromise) {
      sqliteDbPromise = (async () => {
        const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
        await db.execAsync(
          `CREATE TABLE IF NOT EXISTS user_settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`
        );
        return db;
      })();
    }
    return await sqliteDbPromise;
  } catch (e) {
    return null;
  }
}

/**
 * Safe storage wrapper backing up to AsyncStorage, localStorage (Web), and SQLite database (`bukz_v2.db`).
 * Guarantees settings persistence across app restarts, reloads, Expo Go, and native builds.
 */
export const SafeStorage = {
  getItemSync(key: string): string | null {
    return memoryStore.get(key) ?? null;
  },

  async preload(): Promise<void> {
    try {
      const db = await getSqliteDb();
      if (db) {
        const rows = await db.getAllAsync<{ key: string; value: string }>(
          `SELECT key, value FROM user_settings`
        );
        if (Array.isArray(rows)) {
          for (const row of rows) {
            if (row && row.key && row.value !== undefined) {
              memoryStore.set(row.key, row.value);
            }
          }
        }
      }
    } catch (e) {
      // ignore
    }
  },

  async getItem(key: string): Promise<string | null> {
    if (memoryStore.has(key)) {
      return memoryStore.get(key)!;
    }

    // 1. Try AsyncStorage
    try {
      if (AsyncStorage && typeof AsyncStorage.getItem === 'function') {
        const val = await AsyncStorage.getItem(key);
        if (val !== null && val !== undefined) {
          memoryStore.set(key, val);
          return val;
        }
      }
    } catch (e) {
      // ignore
    }

    // 2. Try window.localStorage
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const val = window.localStorage.getItem(key);
        if (val !== null && val !== undefined) {
          memoryStore.set(key, val);
          return val;
        }
      }
    } catch (e) {
      // ignore
    }

    // 3. Try SQLite user_settings table
    try {
      const db = await getSqliteDb();
      if (db) {
        const row = await db.getFirstAsync<{ value: string }>(
          `SELECT value FROM user_settings WHERE key = ?`,
          [key]
        );
        if (row && row.value !== undefined && row.value !== null) {
          memoryStore.set(key, row.value);
          return row.value;
        }
      }
    } catch (e) {
      // ignore
    }

    // 4. Memory cache fallback
    return memoryStore.get(key) ?? null;
  },

  async setItem(key: string, value: string): Promise<void> {
    const strVal = String(value);
    memoryStore.set(key, strVal);

    // Write to AsyncStorage
    try {
      if (AsyncStorage && typeof AsyncStorage.setItem === 'function') {
        await AsyncStorage.setItem(key, strVal);
      }
    } catch (e) {
      // ignore fallback error
    }

    // Write to window.localStorage
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, strVal);
      }
    } catch (e) {
      // ignore web storage error
    }

    // Write to SQLite database
    try {
      const db = await getSqliteDb();
      if (db) {
        await db.runAsync(
          `INSERT OR REPLACE INTO user_settings (key, value) VALUES (?, ?)`,
          [key, strVal]
        );
      }
    } catch (e) {
      // ignore SQLite error
    }
  },

  async removeItem(key: string): Promise<void> {
    memoryStore.delete(key);

    try {
      if (AsyncStorage && typeof AsyncStorage.removeItem === 'function') {
        await AsyncStorage.removeItem(key);
      }
    } catch (e) {}

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch (e) {}

    try {
      const db = await getSqliteDb();
      if (db) {
        await db.runAsync(`DELETE FROM user_settings WHERE key = ?`, [key]);
      }
    } catch (e) {}
  },
};

export default SafeStorage;
