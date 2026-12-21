import fs from 'fs';
import path from 'path';
import { config } from '../server/src/config';
import { loadSourceData, normalizeMediaRelPath } from './load-source';

export function collectReferencedMediaPaths(sourceDir: string): string[] {
  const data = loadSourceData(sourceDir);
  const refs = new Set<string>();

  const add = (p?: string | null) => {
    const rel = normalizeMediaRelPath(p);
    if (rel) refs.add(rel);
  };

  for (const ep of data.episodes) {
    add(ep.cover);
    add(ep.printedCover);
    add(ep.front);
    add(ep.back);
    add(ep.audio);
    for (const pg of ep.pages || []) {
      add(pg.image);
    }
  }

  for (const track of Object.values(data.animTracks)) {
    add(track.file);
    add(track.subtitle);
  }

  for (const item of Object.values(data.offlineWords)) {
    add(item?.file);
  }

  for (const item of Object.values(data.spPronunciations)) {
    add(item?.file);
  }

  for (const bookMap of Object.values(data.wordClips)) {
    for (const pageMap of Object.values(bookMap || {})) {
      for (const clip of Object.values(pageMap || {})) {
        if (Array.isArray(clip)) add(clip[0]);
      }
    }
  }

  for (const clip of Object.values(data.wordClipsGlobal)) {
    if (Array.isArray(clip)) add(clip[0]);
  }

  return Array.from(refs).sort();
}

function archiveMedia(): void {
  const sourceDir = config.sourceBooksDir;
  const mediaDir = config.mediaDir;
  console.log(`[archive] Source: ${sourceDir}`);
  console.log(`[archive] Target: ${mediaDir}`);

  const refs = collectReferencedMediaPaths(sourceDir);
  fs.mkdirSync(mediaDir, { recursive: true });

  let copied = 0;
  let skipped = 0;
  let missing = 0;
  let totalBytes = 0;
  const missingList: string[] = [];

  for (const rel of refs) {
    const src = path.join(sourceDir, rel);
    const dst = path.join(mediaDir, rel);

    if (!fs.existsSync(src)) {
      missing++;
      missingList.push(rel);
      continue;
    }

    const srcStat = fs.statSync(src);
    totalBytes += srcStat.size;

    if (fs.existsSync(dst)) {
      const dstStat = fs.statSync(dst);
      if (dstStat.size === srcStat.size) {
        skipped++;
        continue;
      }
    }

    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    copied++;
  }

  console.log(
    `[archive] Done. referenced=${refs.length} copied=${copied} skipped=${skipped} missing=${missing} totalMB=${(
      totalBytes / 1048576
    ).toFixed(1)}`
  );

  if (missing > 0) {
    console.error('[archive] Missing files sample:', missingList.slice(0, 10));
    process.exit(1);
  }
}

if (require.main === module) {
  archiveMedia();
}
