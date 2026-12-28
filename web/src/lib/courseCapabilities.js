/**
 * Single source of truth for media-driven lesson capabilities & navigation modes.
 *
 * Product rules:
 * - "阅读" tab appears ONLY when a resource has > 1 image (pageCount > 1).
 * - Single-image resources WITH interactive point-read hotspots show "点读" (never "阅读").
 * - "快乐听" tab appears whenever audio is available (loads SRT if present, else page lyrics, else pure vinyl).
 * - "动画" tab appears whenever video is available (uses unified frosted auto-hide stage chrome).
 * - "配音" tab appears when background audio + dubbing timeline are available.
 */
export function getLessonCapabilities(lesson) {
  if (!lesson) {
    return {
      pageCount: 0,
      canRead: false,
      canPointReadSingle: false,
      canOpenReader: false,
      canDub: false,
      canListen: false,
      canWatch: false,
      canWords: false,
      canExam: false,
      isSingleImageOnly: false,
    };
  }
  const pageCount = Number(
    lesson.pageCount ?? (Array.isArray(lesson.pages) ? lesson.pages.length : 0)
  );
  const canRead = pageCount > 1;
  const canPointReadSingle = pageCount === 1 && Boolean(lesson.hasPointReads);
  const canOpenReader = canRead || canPointReadSingle;
  const hasTimeline = Array.isArray(lesson.dubbingTimeline)
    ? lesson.dubbingTimeline.length > 0
    : true;
  const canDub = Boolean(lesson.hasBgAudio && hasTimeline);
  const canListen = Boolean(lesson.hasAudio);
  const canWatch = Boolean(lesson.hasVideo);
  const wordCount = Number(
    lesson.wordCount ?? (Array.isArray(lesson.words) ? lesson.words.length : 0)
  );
  const canWords = wordCount > 0;
  const canExam = Boolean(lesson.hasExam);
  const isSingleImageOnly =
    pageCount === 1 && !canPointReadSingle && !canListen && !canWatch && !canDub;

  return {
    pageCount,
    wordCount,
    canRead,
    canPointReadSingle,
    canOpenReader,
    canDub,
    canListen,
    canWatch,
    canWords,
    canExam,
    isSingleImageOnly,
  };
}

export function buildLessonModes(lesson) {
  const cap = getLessonCapabilities(lesson);
  const modes = [];
  if (cap.canRead) {
    modes.push({ key: 'read', label: '阅读', iconKind: 'read' });
  } else if (cap.canPointReadSingle) {
    modes.push({ key: 'read', label: '点读', iconKind: 'tap' });
  }
  if (cap.canDub) {
    modes.push({ key: 'dub', label: '配音', iconKind: 'mic' });
  }
  if (cap.canWords) {
    modes.push({ key: 'words', label: '单词', iconKind: 'words' });
  }
  if (cap.canExam) {
    modes.push({ key: 'exam', label: '练习', iconKind: 'exam' });
  }
  if (cap.canListen) {
    modes.push({ key: 'audio', label: '快乐听', iconKind: 'audio' });
  }
  if (cap.canWatch) {
    modes.push({ key: 'video', label: '动画', iconKind: 'video' });
  }
  return modes;
}

export function pickDefaultMode(lesson, { sectionSlug = '', radioFlag = false, requestedMode = '' } = {}) {
  const cap = getLessonCapabilities(lesson);
  const req = requestedMode === 'radio' ? 'audio' : requestedMode;

  if (req === 'words' && cap.canWords) return 'words';
  if (req === 'exam' && cap.canExam) return 'exam';
  if (req === 'dub' && cap.canDub && cap.canWatch) return 'dub';
  if (req === 'audio' && cap.canListen) return 'audio';
  if (req === 'video' && cap.canWatch) return 'video';
  if (req === 'read' && cap.canOpenReader) return 'read';

  if (sectionSlug === 'dubbing' && cap.canDub && cap.canWatch) return 'dub';
  if (radioFlag && cap.canListen) return 'audio';
  if (radioFlag && !cap.canListen && cap.canWatch) return 'video';
  if (sectionSlug === 'songs' && cap.canListen) return 'audio';
  if (sectionSlug === 'animations' && cap.canWatch) return 'video';
  if (cap.canRead && (sectionSlug === 'readers' || !cap.canWatch)) return 'read';
  if (cap.canPointReadSingle && !cap.canWatch) return 'read';
  if (cap.canWatch) return 'video';
  if (cap.canListen) return 'audio';
  if (cap.canOpenReader) return 'read';
  if (cap.canWords) return 'words';
  if (cap.canExam) return 'exam';
  return 'fallback';
}
