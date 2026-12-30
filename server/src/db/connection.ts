import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { config } from '../config';
import { applySchema } from './schema';

let dbInstance: Database.Database | null = null;
let currentDbPath: string | null = null;

export function openDatabase(dbPath: string = config.dbPath): Database.Database {
  const dir = path.dirname(dbPath);
  if (dbPath !== ':memory:' && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');
  db.pragma('busy_timeout = 5000');
  db.pragma('cache_size = -8000');
  db.pragma('temp_store = MEMORY');
  db.pragma('mmap_size = 33554432');
  applySchema(db);
  return db;
}

export function getDb(dbPath: string = config.dbPath): Database.Database {
  if (dbInstance && currentDbPath === dbPath) {
    return dbInstance;
  }
  if (dbInstance) {
    dbInstance.close();
  }
  dbInstance = openDatabase(dbPath);
  currentDbPath = dbPath;
  return dbInstance;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    currentDbPath = null;
  }
}
