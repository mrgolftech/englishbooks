import { createApp } from './app';
import { config, isWeakJwtSecret } from './config';
import { closeDb, getDb } from './db/connection';
import { closeCoursesDb } from './db/courseSchema';
import { ensureInitialAdmin } from './db/seed';
import { flushDeviceTouches } from './middleware/auth';

if (config.nodeEnv === 'production' && isWeakJwtSecret(config.jwtSecret)) {
  console.error(
    '[security] FATAL: Refusing to start in production with a default or weak JWT_SECRET (< 32 chars). ' +
      `Generate a strong secret with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
  );
  process.exit(1);
}

const db = getDb(config.dbPath);
const seedRes = ensureInitialAdmin(db);
if (seedRes.created) {
  console.log(`[startup] Initialized admin account: ${seedRes.username}`);
  if (seedRes.generatedPassword) {
    console.log(`[startup] Generated one-time admin password: ${seedRes.generatedPassword}`);
  }
}

const app = createApp({ db });
const server = app.listen(config.port, config.host, () => {
  console.log(`[server] EnglishBooks API listening at http://${config.host}:${config.port} (${config.nodeEnv})`);
});

function shutdown(signal: string) {
  console.log(`[server] Received ${signal}, shutting down...`);
  server.close(() => {
    flushDeviceTouches(db);
    closeCoursesDb();
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
