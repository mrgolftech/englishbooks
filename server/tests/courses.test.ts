import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type Database from 'better-sqlite3';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { openDatabase } from '../src/db/connection';
import { openCoursesDatabase } from '../src/db/courseSchema';
import { ensureInitialAdmin } from '../src/db/seed';

let tmpDir = '';
let db: Database.Database;
let coursesDb: Database.Database | null = null;
let server: http.Server;
let baseUrl = '';
let adminToken = '';

async function api(method: string, urlPath: string, opts?: { token?: string; body?: unknown }) {
  const headers: Record<string, string> = {};
  if (opts?.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts?.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

describe('Phase C1 Courses API & Media Resolver Suite', () => {
  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-courses-test-'));
    const testDbPath = path.join(tmpDir, 'test.db');
    fs.copyFileSync(config.dbPath, testDbPath);
    db = openDatabase(testDbPath);
    db.exec('DELETE FROM users;');
    ensureInitialAdmin(db, {
      username: 'course_admin',
      password: 'AdminPassword123!',
      displayName: '课程测试管理员',
    });

    assert.ok(fs.existsSync(config.coursesDbPath), `courses.db must exist at ${config.coursesDbPath}`);
    coursesDb = openCoursesDatabase(config.coursesDbPath, true);
    const app = createApp({
      db,
      coursesDb,
      disableRateLimit: true,
      silentLogs: true,
      serveWebDist: false,
    });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Bad address');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const login = await api('POST', '/api/auth/login', {
      body: { username: 'course_admin', password: 'AdminPassword123!', deviceId: 'qa-course-1' },
    });
    assert.equal(login.status, 200);
    adminToken = login.data.token;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    coursesDb?.close();
    db?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated access to /api/courses/overview', async () => {
    const res = await api('GET', '/api/courses/overview');
    assert.equal(res.status, 401);
  });

  it('returns 7 sections, 43 collections, 333 books and 20823 lessons', async () => {
    const ov = await api('GET', '/api/courses/overview', { token: adminToken });
    assert.equal(ov.status, 200);
    assert.equal(ov.data.sections.length, 7);
    assert.equal(ov.data.totals.books, 333);
    assert.equal(ov.data.totals.lessons, 20823);

    const cols = await api('GET', '/api/courses/collections', { token: adminToken });
    assert.equal(cols.status, 200);
    assert.equal(cols.data.total, 43);

    const chCols = await api('GET', '/api/courses/collections?section=chapters', { token: adminToken });
    assert.equal(chCols.status, 200);
    assert.equal(chCols.data.total, 7);
  });

  it('fetches collection detail, book chapters, point-read lesson and linked self-made book', async () => {
    const col = await api('GET', '/api/courses/collections/heinemann', { token: adminToken });
    assert.equal(col.status, 200);
    assert.equal(col.data.books.length, 3);

    const mth = await api('GET', '/api/courses/books/54682367', { token: adminToken });
    assert.equal(mth.status, 200);
    assert.equal(mth.data.lessons.length, 709);

    const gk = await api('GET', '/api/courses/books/54684325', { token: adminToken });
    assert.equal(gk.status, 200);
    assert.equal(gk.data.lessons.length, 70);

    const pwWords = await api('GET', '/api/courses/books/54722214/words', { token: adminToken });
    assert.equal(pwWords.status, 200);
    assert.ok(pwWords.data.lessons.length > 0);
    assert.ok(pwWords.data.distractorPool.length >= 20);

    const firstLessonId = gk.data.lessons[0].lessonId;
    const detail = await api('GET', `/api/courses/lessons/${firstLessonId}`, { token: adminToken });
    assert.equal(detail.status, 200);
    assert.ok(detail.data.lesson.pages.length > 0);
    assert.ok(detail.data.lesson.audio.url.startsWith('http'));

    const lf1 = await api('GET', '/api/courses/books/54683160', { token: adminToken });
    assert.equal(lf1.status, 200);
    const linked = lf1.data.lessons.filter((l: any) => l.linkedBookId);
    assert.equal(linked.length, 24);
  });

  it('supports FTS5 search, progress reporting, favorites and admin media mode switch', async () => {
    const search = await api('GET', '/api/courses/search?q=market', { token: adminToken });
    assert.equal(search.status, 200);
    assert.ok(search.data.items.length > 0);

    const targetLesson = search.data.items[0].lessonId;
    const putProg = await api('PUT', `/api/user/course-progress/${targetLesson}`, {
      token: adminToken,
      body: { lastMode: 'read', lastPage: 2, completed: true, durationDeltaSec: 45 },
    });
    assert.equal(putProg.status, 200);

    const ov = await api('GET', '/api/courses/overview', { token: adminToken });
    assert.equal(ov.data.recent.length, 1);
    assert.equal(ov.data.recent[0].lessonId, targetLesson);

    const favOn = await api('POST', '/api/user/course-favorites', {
      token: adminToken,
      body: { targetType: 'book', targetId: '54684325' },
    });
    assert.equal(favOn.status, 200);

    const setHybrid = await api('PUT', '/api/admin/course-settings', {
      token: adminToken,
      body: { mode: 'hybrid' },
    });
    assert.equal(setHybrid.status, 200);
    assert.equal(setHybrid.data.mode, 'hybrid');

    const unauthMedia = await api('GET', '/course-media/..%2F..%2Fpackage.json');
    assert.equal(unauthMedia.status, 401);

    const traversal = await api('GET', '/course-media/..%2F..%2Fpackage.json', { token: adminToken });
    assert.equal(traversal.status, 403);
  });

  it('serves sanitized offline exam with CDN image rewrite, grades submission, and links course words to notebooks', async () => {
    // 海尼曼 GK 第 1 课 22347024（有 9 题测验与 8 词）
    const examRes = await api('GET', '/api/courses/lessons/22347024/exam', { token: adminToken });
    assert.equal(examRes.status, 200);
    assert.equal(examRes.data.primary.questionCount, 9);
    const firstHtml = String(examRes.data.primary.questions[0].titleHtml || '');
    assert.ok(firstHtml.includes('https://'), 'exam image should be rewritten to CDN URL');
    assert.ok(!firstHtml.includes('<script'), 'exam HTML must be sanitized');

    const subRes = await api('POST', '/api/user/course-exam/22347024/submit', {
      token: adminToken,
      body: { correctCount: 8, totalCount: 9 },
    });
    assert.equal(subRes.status, 200);
    assert.equal(subRes.data.score, 89);
    assert.equal(subRes.data.bestScore, 89);

    // 验证 course_words_dict 查词兜底 & 生词本写入课程来源
    const dictRes = await api('GET', '/api/dict/market', { token: adminToken });
    assert.equal(dictRes.status, 200);
    assert.equal(dictRes.data.found, true);

    const nbs = await api('GET', '/api/user/notebooks', { token: adminToken });
    const defaultNbId = nbs.data.notebooks[0].id;
    const addRes = await api('POST', `/api/user/notebooks/${defaultNbId}/items`, {
      token: adminToken,
      body: {
        word: 'market',
        ipa: 'ˈmɑːkɪt',
        zh: '市场',
        courseMediaId: '54684325',
        courseLessonId: '22347024',
        contextSentence: 'I bought a coconut in the market.',
      },
    });
    assert.equal(addRes.status, 201);

    const itemsRes = await api('GET', `/api/user/notebooks/${defaultNbId}/items`, { token: adminToken });
    const hit = itemsRes.data.items.find((x: any) => x.word === 'market');
    assert.ok(hit);
    assert.equal(hit.courseMediaId, '54684325');
    assert.equal(hit.courseLessonId, '22347024');
    assert.ok(hit.courseBookTitle.includes('海尼曼'));

    // 验证趣味配音课（Yakka Dee! 1 第 1 课 28931378）返回伴奏与分句时间轴
    const dubRes = await api('GET', '/api/courses/lessons/28931378', { token: adminToken });
    assert.equal(dubRes.status, 200);
    assert.equal(dubRes.data.lesson.hasBgAudio, true);
    assert.ok(dubRes.data.lesson.bgAudio.url.startsWith('http'));
    assert.ok(dubRes.data.lesson.dubbingTimeline.length > 0);
  });

  it('exposes todayLoop stats, merged /api/user/stats courseStats, and reverse linkedCourse on self-made books', async () => {
    const ovBefore = await api('GET', '/api/courses/overview', { token: adminToken });
    assert.equal(ovBefore.status, 200);
    assert.ok(ovBefore.data.todayLoop && typeof ovBefore.data.todayLoop.totalSec === 'number');

    const rp = await api('PUT', '/api/user/progress/big-green-forest-001', {
      token: adminToken,
      body: { lastPage: 2, completed: true, addDurationSec: 120 },
    });
    assert.equal(rp.status, 200);

    const ov = await api('GET', '/api/courses/overview', { token: adminToken });
    assert.equal(ov.status, 200);
    assert.ok(ov.data.todayLoop.readSec >= 120);
    assert.ok(ov.data.todayLoop.totalSec >= 120);
    assert.ok(ov.data.todayLoop.lessonsToday >= ovBefore.data.todayLoop.lessonsToday + 1);

    const st = await api('GET', '/api/user/stats', { token: adminToken });
    assert.equal(st.status, 200);
    assert.ok(st.data.stats.activeDaysCount >= 1);
    assert.ok(st.data.stats.completedBooks >= 1);
    assert.ok(st.data.stats.vocabCount >= 1);
    assert.equal(typeof st.data.stats.dueReviewCount, 'number');
    assert.ok(st.data.courseStats.startedLessons >= 1);
    assert.ok(st.data.courseStats.examsTaken >= 1);
    assert.equal(st.data.dailyTrend.length, 7);
    assert.equal(st.data.dailyTrend[6].isToday, true);
    assert.ok(st.data.dailyTrend[6].mins >= 2);

    const selfBook = await api('GET', '/api/books/big-green-forest-001', { token: adminToken });
    assert.equal(selfBook.status, 200);
    assert.ok(selfBook.data.book.linkedCourse);
    assert.equal(selfBook.data.book.linkedCourse.mediaId, '54683160');
    assert.equal(selfBook.data.book.linkedCourse.hasVideo, true);
  });
});
