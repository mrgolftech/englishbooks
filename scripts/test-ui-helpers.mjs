import assert from 'node:assert/strict';
import {
  buildLessonModes,
  getLessonCapabilities,
  pickDefaultMode,
} from '../web/src/lib/courseCapabilities.js';
import { cleanBookTitle, cleanChapterTitle, cleanKidMeaning, cleanLessonTitle } from '../web/src/lib/kidText.js';
import { buildIntensiveListenLines } from '../web/src/lib/intensiveListen.js';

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

// 7) Intensive book Happy Listen segmented caption & bilingual pairing
{
  const pages = [
    { pageNo: 3, animStart: 19.7, animEnd: 36.8, dubStart: 0, dubEnd: 7.4, textEn: 'Bird lived in a tree.\nI love my tree.', textZh: '小鸟住在树上。我爱我的树。', isSilent: false },
    { pageNo: 4, animStart: 45.1, animEnd: 57.3, dubStart: 7.4, dubEnd: 15.3, textEn: 'It’s Boom! Bonk!\nOuch!', textZh: '突然一阵声音吓到了小鸟，哎哟。', isSilent: false },
  ];
  const caps = [
    [19.8, 21.8, 'Bird lived in a tree.'],
    [25.9, 28.7, 'I love my tree.'],
    [45.2, 46.1, 'Boom! Bonk!'],
    [46.2, 47.1, 'Boom! Bonk!'],
    [48.0, 49.5, 'Ouch!'],
  ];
  const animLines = buildIntensiveListenLines(pages, caps, 'anim');
  // Page 3 pairs 1:1, page 4 collapses repeated SFX and groups cleanly into 1 bilingual page block
  assert.equal(animLines.length, 3);
  assert.equal(animLines[0].cn, '小鸟住在树上。');
  assert.equal(animLines[1].cn, '我爱我的树。');
  assert.equal(animLines[2].en, 'Boom! Bonk! Ouch!');
  assert.equal(animLines[2].cn, '突然一阵声音吓到了小鸟，哎哟。');

  const dubLines = buildIntensiveListenLines(pages, caps, 'dub');
  assert.equal(dubLines.length, 2);
  assert.equal(dubLines[0].start, 0);
  assert.equal(dubLines[1].start, 7.4);
  assert.equal(dubLines[1].en, "It's Boom! Bonk! Ouch!"); // smart apostrophe normalized

  const fallbackAnim = buildIntensiveListenLines(pages, [], 'anim');
  assert.equal(fallbackAnim.length, 2);
  assert.equal(fallbackAnim[0].start, 19.7);

  // Closing quote stays attached to its sentence
  const qPages = [
    { pageNo: 1, animStart: 0, animEnd: 10, textEn: 'A? B!', textZh: '“你去哪儿？”他问。', isSilent: false },
  ];
  const qCaps = [
    [0, 3, '“Where are you going?”'],
    [3.5, 6, 'he asked.'],
  ];
  const qLines = buildIntensiveListenLines(qPages, qCaps, 'anim');
  assert.equal(qLines[0].en, '"Where are you going?"');
  assert.equal(qLines[0].cn, '“你去哪儿？”');
  assert.equal(qLines[1].cn, '他问。');
}

  assert.equal(cleanLessonTitle('Twirlywoos.S01E01.Full.720p'), 'Twirlywoos S01E01');
  assert.equal(cleanBookTitle('Fly Guy Fun Readers（苍蝇小子）'), 'Fly Guy 苍蝇小子');
  assert.equal(cleanBookTitle('Henry and Mudge（亨利与马奇）'), 'Henry & Mudge');
  assert.equal(cleanBookTitle('Reading AtoZ-aa'), 'RAZ aa');
  assert.equal(cleanBookTitle('女巫—罗尔德·达尔系列'), '女巫');
  assert.equal(cleanChapterTitle('Magic Tree House - 01 Dinosaurs Before Dark'), '01 Dinosaurs Before Dark');
  console.log('[test:ui-helpers] OK (7 assertion groups passed)');
