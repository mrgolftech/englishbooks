import fs from 'fs';
import path from 'path';
import cors from 'cors';
import express from 'express';
import morgan from 'morgan';
import type Database from 'better-sqlite3';
import { config } from './config';
import { getCatalog } from './db/catalogCache';
import { getCourseCatalog } from './db/courseCatalogCache';
import { getCoursesDb } from './db/courseSchema';
import { requireMediaAuth } from './middleware/auth';
import { compressResponse, servePrecompressed } from './middleware/compress';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createApiLimiter, securityHeaders } from './middleware/security';
import { createAdminRouter } from './routes/admin';
import { createAuthRouter } from './routes/auth';
import { createBooksRouter } from './routes/books';
import { createCoursesRouter } from './routes/courses';
import { createCourseAdminRouter, createCourseUserRouter } from './routes/courseUser';
import { createDictRouter } from './routes/dict';
import { createLearningRouter } from './routes/learning';
import { createMediaRouter } from './routes/media';
import { createUserRouter } from './routes/user';

export interface CreateAppOptions {
  db: Database.Database;
  coursesDb?: Database.Database | null;
  mediaDir?: string;
  courseMediaDir?: string;
  webDistDir?: string;
  serveWebDist?: boolean;
  disableRateLimit?: boolean;
  silentLogs?: boolean;
}

export function createApp(options: CreateAppOptions): express.Express {
  const app = express();
  const mediaDir = options.mediaDir || config.mediaDir;
  const courseMediaDir = options.courseMediaDir ?? config.courseMediaDir;
  const coursesDb = options.coursesDb !== undefined ? options.coursesDb : getCoursesDb(config.coursesDbPath);
  const webDistDir = options.webDistDir || config.webDistDir;
  getCatalog(options.db);
  if (coursesDb) getCourseCatalog(coursesDb);

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(securityHeaders);
  app.use(compressResponse);
  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  if (!options.silentLogs) app.use(morgan('dev'));
  app.use(express.json({ limit: '1mb' }));
  app.use((req, _res, next) => {
    req.db = options.db;
    req.coursesDb = coursesDb;
    req.courseMediaDir = courseMediaDir;
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api', createApiLimiter(Boolean(options.disableRateLimit)));
  app.use('/api/auth', createAuthRouter(Boolean(options.disableRateLimit)));
  app.use('/api', createBooksRouter());
  app.use('/api/courses', createCoursesRouter());
  app.use('/api/dict', createDictRouter());
  app.use('/api/user', createUserRouter());
  app.use('/api/user', createLearningRouter());
  app.use('/api/user', createCourseUserRouter());
  app.use('/api/admin', createCourseAdminRouter());
  app.use('/api/admin', createAdminRouter(mediaDir));
  app.use('/media', requireMediaAuth, createMediaRouter(mediaDir));
  app.use('/course-media', requireMediaAuth, createMediaRouter(courseMediaDir));
  app.use('/api/*', notFoundHandler);
  app.use('/media/*', notFoundHandler);
  app.use('/course-media/*', notFoundHandler);
  app.use('/__littleread_offline__/*', notFoundHandler);

  const shouldServeSpa =
    options.serveWebDist ?? (config.nodeEnv === 'production' && fs.existsSync(path.join(webDistDir, 'index.html')));

  if (shouldServeSpa && fs.existsSync(path.join(webDistDir, 'index.html'))) {
    app.use('/assets', servePrecompressed(path.join(webDistDir, 'assets')), express.static(path.join(webDistDir, 'assets'), { maxAge: '1y', immutable: true }));
    app.use(
      servePrecompressed(webDistDir),
      express.static(webDistDir, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('site.webmanifest') ||
            filePath.endsWith('app-shell-manifest.json')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      const p = req.path || '/';
      const isHiddenPath = /(?:^|\/)\./.test(p);
      const isMissingFile = /\.(?:js|mjs|css|map|json|webmanifest|txt|xml|ico|svg|png|jpe?g|webp|gif|woff2?|ttf|eot|mp3|mp4|webm|pdf|zip|php|asp|aspx|jsp|env|bak|sql|yml|yaml|ini|conf|log)$/i.test(p);
      if (isHiddenPath || isMissingFile) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(webDistDir, 'index.html'));
    });
    app.use(notFoundHandler);
  } else {
    app.use(notFoundHandler);
  }

  app.use(errorHandler);
  return app;
}
