import fs from 'fs';
import path from 'path';
import vm from 'vm';

export interface RawPage {
  page: number;
  text?: string;
  image?: string;
}

export interface RawEpisode {
  id: string;
  number: string;
  title: string;
  mission?: string;
  series: string;
  seriesTitle: string;
  coverLayout?: string;
  cover?: string;
  printedCover?: string;
  front?: string;
  back?: string;
  audio?: string;
  audioSource?: string;
  pages?: RawPage[];
}

export interface RawLearningPage {
  zh?: string;
  vocab?: Array<[string, string]>;
  sentence?: [string, string];
}

export interface RawAnimTrack {
  file?: string;
  subtitle?: string;
  timing?: Record<string, number>;
  ends?: Record<string, number>;
  captions?: Array<[number, number, string]>;
}

export interface RawDictEntry {
  head?: string;
  ipa?: string[];
  zh?: string[];
}

export interface LoadedSourceData {
  sourceDir: string;
  episodes: RawEpisode[];
  dubTiming: Record<string, Record<string, number>>;
  learning: Record<string, Record<string, RawLearningPage>>;
  animTracks: Record<string, RawAnimTrack>;
  dictMain: Record<string, RawDictEntry>;
  dictSpacePatrol: Record<string, RawDictEntry>;
  wordRefEntries: Record<string, RawDictEntry>;
  wordRefPatches: Record<string, Record<string, [string, string]>>;
  offlineWords: Record<string, { file?: string; kind?: string }>;
  spPronunciations: Record<string, { file?: string; kind?: string }>;
  wordClips: Record<string, Record<string, Record<string, [string, number, number]>>>;
  wordClipsGlobal: Record<string, [string, number, number]>;
}

const SOURCE_SCRIPTS = [
  'episodes.js',
  'audio-timing.js',
  'animation-audio/tracks.js',
  'word-audio/manifest.js',
  'space-patrol/collection.js',
  'space-patrol/extra-055-096.js',
];

export function normalizeMediaRelPath(input?: string | null): string {
  if (!input || typeof input !== 'string') return '';
  return input.trim().replace(/\\/g, '/').replace(/^\.?\//, '');
}

export function loadSourceData(sourceDir: string): LoadedSourceData {
  const ctx: { window: Record<string, any> } = { window: {} };
  for (const rel of SOURCE_SCRIPTS) {
    const full = path.join(sourceDir, rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Missing source script: ${full}`);
    }
    vm.runInNewContext(fs.readFileSync(full, 'utf8'), ctx, { filename: full });
  }

  const w = ctx.window;
  const sp = w.LITTLEFOX_SPACE_PATROL || {};
  const episodes: RawEpisode[] = [
    ...(w.SPACE_PATROL_EPISODES || []),
    ...(sp.episodes || []),
    ...(w.LITTLEFOX_SPACE_PATROL_EXTRA || []),
  ];

  return {
    sourceDir,
    episodes,
    dubTiming: {
      ...(w.SPACE_PATROL_TIMING || {}),
      ...(sp.timing || {}),
      ...(w.LITTLEFOX_SPACE_PATROL_EXTRA_TIMING || {}),
    },
    learning: {
      ...(w.SPACE_PATROL_LEARNING || {}),
      ...(sp.learning || {}),
    },
    animTracks: w.LITTLEFOX_ANIMATION_TRACKS || {},
    dictMain: w.SPACE_PATROL_DICT || {},
    dictSpacePatrol: sp.dictionary || {},
    wordRefEntries: w.LITTLEFOX_WORD_REFERENCE?.entries || {},
    wordRefPatches: w.LITTLEFOX_WORD_REFERENCE?.patches || {},
    offlineWords: w.LITTLEFOX_OFFLINE_WORDS || {},
    spPronunciations: sp.pronunciations || {},
    wordClips: w.LITTLEFOX_WORD_CLIPS || {},
    wordClipsGlobal: w.LITTLEFOX_WORD_CLIPS_GLOBAL || {},
  };
}
