import type Database from 'better-sqlite3';

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  email: string;
  role: 'admin' | 'member';
  tokenVersion: number;
  deviceId: string;
  mustChangePassword: boolean;
}

declare global {
  namespace Express {
    interface Request {
      db: Database.Database;
      authUser?: AuthUser;
    }
  }
}

export {};
