import assert from 'node:assert/strict';
import {
  buildLessonModes,
  getLessonCapabilities,
  pickDefaultMode,
} from '../web/src/lib/courseCapabilities.js';
import { cleanKidMeaning, cleanLessonTitle } from '../web/src/lib/kidText.js';

// 1) Strict pageCount > 1 rule for "阅读"
{
  const posterOnly = { pageCount: 1, hasPointReads: false, hasAudio: true, hasVideo: true };
  const cap = getLessonCapabilities(posterOnly);
  assert.equal(cap.canRead, false);
  assert.equal(cap.canPointReadSingle, false);
  assert.deepEqual(
    buildLessonModes(posterOnly).map((m) => m.label),
    ['快乐听', '动画'],
  );
  assert.equal(pickDefaultMode(posterOnly, { sectionSlug: 'songs' }), 'audio');
  assert.equal(pickDefaultMode(posterOnly, { sectionSlug: 'animations' }), 'video');
}

// 2) Single-page textbook with point-read hotspots uses "点读", never "阅读"
{
  const textbook = { pageCount: 1, hasPointReads: true, hasAudio: true, hasVideo: false };
  const modes = buildLessonModes(textbook);
  assert.deepEqual(modes.map((m) => m.label), ['点读', '快乐听']);
  assert.equal(modes.some((m) => m.label === '阅读'), false);
}

// 3) Video-only lessons never expose "快乐听" or "阅读"
{
  const vidOnly = { pageCount: 0, hasAudio: false, hasVideo: true };
  const modes = buildLessonModes(vidOnly);
  assert.deepEqual(modes.map((m) => m.label), ['动画']);
  assert.equal(pickDefaultMode(vidOnly, { radioFlag: true }), 'video');
}

// 4) Multi-page graded reader exposes full learning loop
{
  const reader = {
    pageCount: 9,
    hasPointReads: true,
    hasAudio: true,
    hasVideo: false,
    wordCount: 8,
    hasExam: true,
  };
  assert.deepEqual(
    buildLessonModes(reader).map((m) => m.label),
    ['阅读', '单词', '练习', '快乐听'],
  );
  assert.equal(pickDefaultMode(reader, { sectionSlug: 'readers' }), 'read');
  assert.equal(pickDefaultMode(reader, { requestedMode: 'words' }), 'words');
}

// 5) Dictionary meaning cleaner removes brackets, adult gloss lines, and separates POS
assert.deepEqual(cleanKidMeaning('[数] 计算，计数'), { pos: '', zh: '计算，计数' });
assert.deepEqual(cleanKidMeaning('n. 市场，集市；v. 销售；推销'), { pos: 'n.', zh: '市场，集市' });
assert.deepEqual(cleanKidMeaning('having a neighbor：有一个邻居'), { pos: '', zh: '有一个邻居' });

// 6) Lesson title SEO cleaner
assert.equal(
  cleanLessonTitle('A Alligator ABC Alphabet Songs Phonics PINKFONG Songs for Children'),
  'A Alligator ABC Alphabet Songs Phonics',
);
assert.equal(cleanLessonTitle('Five Little Monkeys Super Simple Songs'), 'Five Little Monkeys');

console.log('[test:ui-helpers] OK (6 assertion groups passed)');
