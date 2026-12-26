import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import CourseImg from '../components/CourseImg';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  CloseIcon,
  HeartIcon,
  ListMusicIcon,
  PlayIcon,
  SearchIcon,
} from '../components/Icons';
import KidsCourseBook from '../components/kids/KidsCourseBook';
import { useViewport } from '../hooks/useViewport';

const STATUS_OPTS = [
  { value: 'all', label: '全部课时' },
  { value: 'unread', label: '未学' },
  { value: 'completed', label: '已完成' },
  { value: 'exam', label: '含测验' },
];

export default function CourseBook() {
  const { mediaId } = useParams();
  const { isKidsLandscape } = useViewport();
  const [searchParams, setSearchParams] = useSearchParams();
  const chapter = searchParams.get('chapter') || 'all';
  const status = searchParams.get('status') || 'all';
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fav, setFav] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const qs = new URLSearchParams({ chapter, status });
    apiFetch(`/api/courses/books/${encodeURIComponent(mediaId || '')}?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setFav(Boolean(res.book?.isFavorite));
      })
      .catch((err) => {
        if (active) setError(err?.message || '加载课程目录失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mediaId, chapter, status]);

  const setParam = (key, val) => {
    const next = new URLSearchParams(searchParams);
    if (!val || val === 'all') next.delete(key);
    else next.set(key, val);
    setSearchParams(next, { replace: true });
  };

  const filteredLessons = useMemo(() => {
    const list = data?.lessons || [];
    const needle = q.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((l) => String(l.title || '').toLowerCase().includes(needle) || String(l.seq) === needle);
  }, [data, q]);

  const handleToggleFav = async () => {
    if (!mediaId) return;
    const nextFav = !fav;
    setFav(nextFav);
    try {
      if (nextFav) {
        await apiFetch('/api/user/course-favorites', { method: 'POST', body: { targetType: 'book', targetId: mediaId } });
      } else {
        await apiFetch(`/api/user/course-favorites/book/${encodeURIComponent(mediaId)}`, { method: 'DELETE' });
      }
    } catch {
      setFav(!nextFav);
    }
  };

  if (loading && !data) {
    return (
      <div className={isKidsLandscape ? 'kids-root kids-loading-screen' : 'page-wrap lr-loading-box'} role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在加载课程目录…</span>
      </div>
    );
  }
  if (error || !data?.book) {
    return (
      <div className="page-wrap">
        <div className="panel-card">
          <p>{error || '课程不存在'}</p>
          <Link to="/courses" className="btn-secondary">返回启蒙课程</Link>
        </div>
      </div>
    );
  }

  const { book, chapters } = data;
  const backUrl = book.collectionIsSingle
    ? `/courses?section=${book.sectionSlug}`
    : isKidsLandscape
      ? `/courses?section=${encodeURIComponent(book.sectionSlug)}&col=${encodeURIComponent(book.collectionSlug)}`
      : `/courses/collection/${book.collectionSlug}`;
  const isSongBook = book.sectionSlug === 'songs';
  const pct = book.lessonCount > 0 ? Math.round((book.completedLessons / book.lessonCount) * 100) : 0;

  if (isKidsLandscape) {
    return (
      <KidsCourseBook
        book={book}
        chapters={chapters}
        lessons={filteredLessons}
        activeChapter={chapter}
        onSelectChapter={(val) => setParam('chapter', val)}
        backUrl={backUrl}
      />
    );
  }

  return (
    <div className="page-wrap">
      <nav className="course-breadcrumb" aria-label="面包屑">
        <Link to={backUrl} className="btn-secondary btn-sm">
          <ArrowLeftIcon size={16} />
          <span>{book.collectionIsSingle ? book.sectionTitle : book.collectionTitle}</span>
        </Link>
        <span>/</span>
        <span>{book.title}</span>
      </nav>

      <section className="panel-card course-hero">
        <CourseImg src={book.coverUrl} fallbackSrc={book.coverFallbackUrl} alt={book.title} className="course-hero-cover" />
        <div className="course-hero-body">
          <h1 style={{ margin: 0, fontSize: 22 }}>{book.title}</h1>
          <div className="course-lesson-tags">
            <span className="course-tag-chip">{book.sectionTitle}</span>
            <span className="course-tag-chip">{book.lessonCount} 课时</span>
            <span className="course-tag-chip">已完成 {book.completedLessons}/{book.lessonCount}（{pct}%）</span>
            {(book.skills || []).map((s) => (
              <span key={s} className="course-tag-chip accent">{s}</span>
            ))}
          </div>
          {book.promoHighlight && <div className="course-tip-box"><strong>亮点：</strong>{book.promoHighlight}</div>}
          {book.dailyUsage && <div className="course-tip-box"><strong>建议用法：</strong>{book.dailyUsage}</div>}
          <div className="course-filter-bar" style={{ marginTop: 4 }}>
            {book.resumeLessonId && (
              <Link
                to={`/courses/${book.mediaId}/lessons/${book.resumeLessonId}`}
                className="btn-primary"
              >
                <PlayIcon size={16} />
                <span>{book.studiedLessons > 0 ? '继续学习' : '开始第 1 课'}</span>
              </Link>
            )}
            {isSongBook && book.resumeLessonId && (
              <Link
                to={`/courses/${book.mediaId}/lessons/${book.resumeLessonId}?autoplay=1&radio=1`}
                className="btn-secondary"
              >
                <ListMusicIcon size={16} />
                <span>顺序连播电台</span>
              </Link>
            )}
            <button type="button" className="btn-secondary" onClick={handleToggleFav}>
              <HeartIcon size={16} filled={fav} />
              <span>{fav ? '已收藏' : '收藏课程'}</span>
            </button>
          </div>
        </div>
      </section>

      <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {chapters.length > 1 && (
          <div className="course-filter-bar" role="tablist" aria-label="章节切换">
            <button
              type="button"
              className={`course-tab-btn ${chapter === 'all' ? 'active' : ''}`}
              onClick={() => setParam('chapter', 'all')}
            >
              <span>全部章节</span>
              <span className="course-tab-count">{book.lessonCount}</span>
            </button>
            {chapters.map((ch) => (
              <button
                key={ch.chapterId}
                type="button"
                className={`course-tab-btn ${chapter === ch.chapterId ? 'active' : ''}`}
                onClick={() => setParam('chapter', ch.chapterId)}
              >
                <span>{ch.title}</span>
                <span className="course-tab-count">{ch.lessonCount}</span>
              </button>
            ))}
          </div>
        )}

        <div className="course-search-row">
          <div className="course-filter-bar">
            {STATUS_OPTS.map((o) => (
              <button
                key={o.value}
                type="button"
                className={`course-tab-btn ${status === o.value ? 'active' : ''}`}
                onClick={() => setParam('status', o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
          <div className="course-search-box">
            <SearchIcon size={16} className="course-search-icon" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="筛选课名或序号..."
            />
            {q && (
              <button type="button" className="course-search-clear" onClick={() => setQ('')} aria-label="清空">
                <CloseIcon size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="course-lesson-list">
          {filteredLessons.map((l) => (
            <div key={l.lessonId} className="course-lesson-row">
              <Link
                to={`/courses/${book.mediaId}/lessons/${l.lessonId}`}
                style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}
              >
                <CourseImg src={l.snapshotUrl} fallbackSrc={l.snapshotFallbackUrl} alt={l.title} className="course-lesson-thumb" />
                <div className="course-lesson-info">
                  <span className="course-lesson-title">
                    {String(l.seq).padStart(2, '0')}. {l.title}
                  </span>
                  <div className="course-lesson-tags">
                    {l.hasPages && <span className="course-tag-chip">{l.hasPointReads ? '点读绘本' : '绘本'} {l.pageCount}页</span>}
                    {l.hasVideo && <span className="course-tag-chip">视频</span>}
                    {l.hasBgAudio && <span className="course-tag-chip accent">伴奏配音</span>}
                    {l.wordCount > 0 && <span className="course-tag-chip">{l.wordCount} 词</span>}
                    {l.hasExam && <span className="course-tag-chip">{l.examQuestionCount} 题</span>}
                    {l.progress?.completed && (
                      <span className="course-tag-chip success">
                        <CheckCircleIcon size={12} /> 已学完
                      </span>
                    )}
                  </div>
                </div>
              </Link>
              {l.linkedBookId && (
                <Link
                  to={`/read/${l.linkedBookId}`}
                  state={{ backTo: `/courses/${book.mediaId}` }}
                  className="btn-secondary btn-sm"
                  title="打开自制精讲版阅读器"
                >
                  精讲版
                </Link>
              )}
            </div>
          ))}
          {!filteredLessons.length && (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-secondary)' }}>暂无符合条件的课时</div>
          )}
        </div>
      </section>
    </div>
  );
}
