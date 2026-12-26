import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api/client';
import CourseImg from '../components/CourseImg';
import { CloseIcon, SearchIcon } from '../components/Icons';
import KidsCategoryShelf from '../components/kids/KidsCategoryShelf';
import KidsCoursesHome from '../components/kids/KidsCoursesHome';
import { useViewport } from '../hooks/useViewport';

const INTENSIVE_SECTION_SLUG = 'intensive-books';

function resolveIntensiveAgeTracks(levelTag) {
  const tag = String(levelTag || '').toLowerCase();
  if (tag.includes('1')) return ['3-4岁', '4-5岁'];
  if (tag.includes('2')) return ['4-5岁', '5-6岁'];
  return ['5-6岁'];
}

const AGE_OPTIONS = [
  { value: 'all', label: '全年龄' },
  { value: '3-4岁', label: '3–4 岁' },
  { value: '4-5岁', label: '4–5 岁' },
  { value: '5-6岁', label: '5–6 岁' },
];

const ROLE_OPTIONS = [
  { value: 'all', label: '全部系列' },
  { value: 'core', label: '核心主线' },
  { value: 'optional', label: '拓展选配' },
];

export default function Courses() {
  const { isKidsLandscape } = useViewport();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSection = searchParams.get('section') || '';
  const section = rawSection || 'all';
  const colParam = searchParams.get('col') || '';
  const age = searchParams.get('age') || 'all';
  const role = searchParams.get('role') || 'all';
  const q = searchParams.get('q') || '';

  const [searchInput, setSearchInput] = useState(q);
  const [overview, setOverview] = useState(null);
  const [intensiveSeries, setIntensiveSeries] = useState([]);
  const [allKidsCollections, setAllKidsCollections] = useState([]);
  const [collections, setCollections] = useState([]);
  const [searchHits, setSearchHits] = useState([]);
  const [bookSearchHits, setBookSearchHits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  const updateQuery = useCallback(
    (patch) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === 'all') next.delete(k);
        else next.set(k, String(v));
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() !== q) updateQuery({ q: searchInput.trim() });
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, q, updateQuery]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch('/api/courses/overview'),
      apiFetch('/api/series').catch(() => ({ series: [] })),
      apiFetch('/api/courses/collections').catch(() => ({ items: [] })),
    ])
      .then(([ovRes, seriesRes, allColRes]) => {
        if (!active) return;
        setOverview(ovRes);
        setIntensiveSeries(seriesRes?.series || []);
        setAllKidsCollections(allColRes?.items || []);
      })
      .catch((err) => {
        if (active) setError(err?.message || '加载课程概览失败');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    if (section === INTENSIVE_SECTION_SLUG) {
      setCollections([]);
      setSearchHits([]);
      if (!q) {
        setBookSearchHits([]);
        setLoading(false);
        return () => {
          active = false;
        };
      }
      apiFetch(`/api/books?q=${encodeURIComponent(q)}&limit=12`)
        .then((res) => {
          if (active) setBookSearchHits(res?.items || []);
        })
        .catch(() => {
          if (active) setBookSearchHits([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    const qs = new URLSearchParams({ section, age, role, q });
    const reqs = [apiFetch(`/api/courses/collections?${qs.toString()}`)];
    if (q) {
      reqs.push(apiFetch(`/api/courses/search?q=${encodeURIComponent(q)}&limit=18`));
      if (section === 'all') {
        reqs.push(apiFetch(`/api/books?q=${encodeURIComponent(q)}&limit=12`).catch(() => ({ items: [] })));
      }
    }
    Promise.all(reqs)
      .then(([colRes, hitRes, bookRes]) => {
        if (!active) return;
        setCollections(colRes.items || []);
        setSearchHits(hitRes?.items || []);
        setBookSearchHits(bookRes?.items || []);
      })
      .catch((err) => {
        if (active) setError(err?.message || '加载课程合集失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, age, role, q]);

  const sections = overview?.sections || [];
  const recent = overview?.recent || [];
  const todayLoop = overview?.todayLoop || { listenSec: 0, watchSec: 0, readSec: 0, phonicsSec: 0, speakSec: 0, totalSec: 0, lessonsToday: 0 };
  const totalBooks = overview?.totals?.books || 129;
  const totalLessons = overview?.totals?.lessons || 5297;
  const totalIntensiveBooks = useMemo(
    () => intensiveSeries.reduce((acc, s) => acc + (s.bookCount || 0), 0) || 438,
    [intensiveSeries]
  );
  const courseCollectionCount = useMemo(
    () => sections.reduce((acc, s) => acc + (s.collectionCount || 0), 0) || 28,
    [sections]
  );
  const allCollectionsCount = courseCollectionCount + intensiveSeries.length;
  const intensiveCollections = useMemo(
    () =>
      intensiveSeries.map((s) => ({
        slug: `intensive-${s.slug}`,
        seriesSlug: s.slug,
        isIntensiveBook: true,
        targetUrl: `/books?series=${encodeURIComponent(s.slug)}`,
        title: s.title,
        subtitle: s.description || '',
        role: 'core',
        ageTracks: resolveIntensiveAgeTracks(s.levelTag),
        stepLabel: s.levelTag ? `动画精讲 · ${s.levelTag}` : '动画精讲',
        coverUrl: mediaUrl(s.coverPath),
        coverFallbackUrl: '',
        bookCount: s.bookCount || 0,
        lessonCount: s.bookCount || 0,
        completedLessons: s.completedCount || 0,
        readCount: s.readCount || 0,
      })),
    [intensiveSeries]
  );
  const filteredIntensive = useMemo(() => {
    const qL = q.toLowerCase();
    return intensiveCollections.filter((c) => {
      if (age !== 'all' && !c.ageTracks.includes(age)) return false;
      if (role !== 'all' && c.role !== role) return false;
      if (qL && !`${c.title} ${c.subtitle} ${c.stepLabel} ${c.seriesSlug}`.toLowerCase().includes(qL)) {
        return false;
      }
      return true;
    });
  }, [intensiveCollections, age, role, q]);
  const displayedCollections =
    section === INTENSIVE_SECTION_SLUG
      ? filteredIntensive
      : section === 'all'
        ? [...collections, ...filteredIntensive]
        : collections;
  const totalSectionCount = (sections.length || 6) + (intensiveSeries.length > 0 ? 1 : 0);
  const activeSectionMeta = sections.find((s) => s.slug === section);
  const loopItems = [
    { slug: 'songs', label: '听 · 儿歌', target: 10, mins: Math.round(todayLoop.listenSec / 60) },
    { slug: 'animations', label: '看 · 动画', target: 10, mins: Math.round(todayLoop.watchSec / 60) },
    { slug: 'readers', label: '读 · 分级', target: 10, mins: Math.round(todayLoop.readSec / 60) },
    { slug: 'phonics', label: '拼 · 解码', target: 5, mins: Math.round(todayLoop.phonicsSec / 60) },
    { slug: 'dubbing', label: '说 · 配音', target: 5, mins: Math.round(todayLoop.speakSec / 60) },
  ];

  if (isKidsLandscape) {
    if (rawSection && rawSection !== 'all') {
      return (
        <KidsCategoryShelf
          sectionSlug={rawSection}
          initialColSlug={colParam}
          allCollections={allKidsCollections}
          intensiveSeries={intensiveSeries}
          onSelectCol={(slug) => updateQuery({ section: rawSection, col: slug })}
        />
      );
    }
    return (
      <KidsCoursesHome
        overview={overview}
        intensiveSeries={intensiveSeries}
        allCollections={allKidsCollections}
      />
    );
  }

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <h1>启蒙课程</h1>
          <p>
            学龄前 3–6 岁全体系 · {totalSectionCount} 大板块 · {totalBooks} 册启蒙教材（{totalLessons.toLocaleString()} 课时）+ {totalIntensiveBooks} 册动画精讲
          </p>
        </div>
      </header>

      <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-label="每日30分钟启蒙闭环">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: 14 }}>今日 30 分钟启蒙闭环</strong>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            今日已学 {Math.round(todayLoop.totalSec / 60)} 分钟 · {todayLoop.lessonsToday} 课时（点击直达对应板块）
          </span>
        </div>
        <div className="loop-guide-grid">
          {loopItems.map((it) => {
            const pct = Math.min(100, Math.round((it.mins / it.target) * 100));
            return (
              <button
                key={it.slug}
                type="button"
                className={`loop-chip ${section === it.slug ? 'active' : ''}`}
                onClick={() => updateQuery({ section: it.slug })}
              >
                <div className="loop-chip-top">
                  <span>{it.label}</span>
                  <span style={{ fontSize: 11, color: 'var(--accent)' }}>{it.mins}/{it.target}m</span>
                </div>
                <div className="course-progress-bar">
                  <div className="course-progress-fill" style={{ width: `${pct}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {recent.length > 0 && (
        <section aria-label="继续学习">
          <div style={{ marginBottom: 8, fontSize: 15, fontWeight: 700 }}>继续学习</div>
          <div className="course-recent-grid">
            {recent.slice(0, 3).map((item) => (
              <Link
                key={item.lessonId}
                to={`/courses/${item.mediaId}/lessons/${item.lessonId}`}
                className="course-recent-card"
              >
                <CourseImg src={item.coverUrl} fallbackSrc={item.coverFallbackUrl} alt={item.lessonTitle} className="course-recent-thumb" />
                <div className="course-recent-meta">
                  <span className="course-recent-book">{item.bookTitle}</span>
                  <strong className="course-recent-title">{item.lessonTitle}</strong>
                  <span className="course-recent-book">
                    {item.completed ? '已完成' : `第 ${item.seq} 课 · 继续学习`}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="course-filter-bar" role="tablist" aria-label="课程板块">
          <button
            type="button"
            className={`course-tab-btn ${section === 'all' ? 'active' : ''}`}
            onClick={() => updateQuery({ section: 'all' })}
          >
            <span>全部板块</span>
            <span className="course-tab-count">{allCollectionsCount}</span>
          </button>
          {sections.map((s) => (
            <button
              key={s.slug}
              type="button"
              className={`course-tab-btn ${section === s.slug ? 'active' : ''}`}
              onClick={() => updateQuery({ section: s.slug })}
            >
              <span>{s.title}</span>
              <span className="course-tab-count">{s.collectionCount}</span>
            </button>
          ))}
          {intensiveSeries.length > 0 && (
            <button
              type="button"
              className={`course-tab-btn ${section === INTENSIVE_SECTION_SLUG ? 'active' : ''}`}
              onClick={() => updateQuery({ section: INTENSIVE_SECTION_SLUG })}
            >
              <span>动画精讲</span>
              <span className="course-tab-count">{intensiveSeries.length}</span>
            </button>
          )}
        </div>

        {section === INTENSIVE_SECTION_SLUG ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
            <span>{intensiveSeries.length} 大经典分级动画精讲系列 · 共 {totalIntensiveBooks} 册有声绘本，支持双音轨朗读、点词查义与生词本联动</span>
            <Link to="/books" style={{ color: 'var(--accent)', fontWeight: 600 }}>进入完整书架 →</Link>
          </div>
        ) : activeSectionMeta?.subtitle ? (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{activeSectionMeta.subtitle}</div>
        ) : null}

        <div className="course-search-row">
          <div className="course-filter-bar">
            {AGE_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                className={`course-tab-btn ${age === o.value ? 'active' : ''}`}
                onClick={() => updateQuery({ age: o.value })}
              >
                {o.label}
              </button>
            ))}
            {ROLE_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                className={`course-tab-btn ${role === o.value ? 'active' : ''}`}
                onClick={() => updateQuery({ role: o.value })}
              >
                {o.label}
              </button>
            ))}
          </div>

          <div className="course-search-box">
            <SearchIcon size={16} className="course-search-icon" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="搜系列、课名或中英文台词..."
              aria-label="搜索课程或台词"
            />
            {searchInput && (
              <button type="button" className="course-search-clear" onClick={() => setSearchInput('')} aria-label="清空搜索">
                <CloseIcon size={14} />
              </button>
            )}
          </div>
        </div>
      </section>

      {error && <div className="panel-card" style={{ color: 'var(--danger)' }}>{error}</div>}

      {loading ? (
        <div className="panel-card">正在加载课程合集...</div>
      ) : (
        <>
          <section className="course-card-grid" aria-label="系列合集列表">
            {displayedCollections.map((c) => {
              const targetUrl = c.isIntensiveBook
                ? c.targetUrl
                : c.singleMediaId
                  ? `/courses/${c.singleMediaId}`
                  : `/courses/collection/${c.slug}`;
              const pct = c.lessonCount > 0 ? Math.round((c.completedLessons / c.lessonCount) * 100) : 0;
              return (
                <Link key={c.slug} to={targetUrl} className="course-card">
                  <div className="course-card-cover-wrap">
                    <CourseImg src={c.coverUrl} fallbackSrc={c.coverFallbackUrl} alt={c.title} className="course-card-cover" />
                    <div className="course-badge-row">
                      {c.stepLabel ? (
                        <span className="course-pill step">{c.stepLabel}</span>
                      ) : c.role === 'core' ? (
                        <span className="course-pill core">核心</span>
                      ) : null}
                      <span className="course-pill">{c.bookCount > 1 ? `${c.bookCount} 册` : `${c.lessonCount} 课`}</span>
                    </div>
                  </div>
                  <div className="course-card-body">
                    <h3 className="course-card-title">{c.title}</h3>
                    <p className="course-card-sub">{c.subtitle}</p>
                    <div className="course-card-meta">
                      {c.isIntensiveBook ? (
                        <>
                          <span>{c.bookCount} 册</span>
                          <span>双音轨</span>
                          <span>点词精讲</span>
                          {c.readCount > 0 && <span>已读 {c.readCount}</span>}
                        </>
                      ) : (
                        <>
                          <span>{c.lessonCount} 课</span>
                          {c.videoCount > 0 && <span>视频</span>}
                          {c.pointReadCount > 0 && <span>点读</span>}
                          {c.dubbingCount > 0 && <span>配音</span>}
                          {c.examCount > 0 && <span>测验</span>}
                        </>
                      )}
                    </div>
                    {pct > 0 && (
                      <div className="course-progress-bar">
                        <div className="course-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </section>

          {!displayedCollections.length && !searchHits.length && !bookSearchHits.length && (
            <div className="panel-card" style={{ color: 'var(--text-secondary)' }}>当前筛选条件下暂无匹配合集</div>
          )}

          {q && bookSearchHits.length > 0 && (
            <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ fontSize: 15 }}>匹配动画精讲（{bookSearchHits.length}）</strong>
              <div className="course-lesson-list">
                {bookSearchHits.map((b) => (
                  <Link key={b.id} to={`/read/${b.id}`} state={{ backTo: '/courses' }} className="course-lesson-row">
                    <CourseImg src={mediaUrl(b.coverPath)} alt={b.title} className="course-lesson-thumb" />
                    <div className="course-lesson-info">
                      <span className="course-lesson-title">{b.seriesTitle} · #{b.number} {b.title}</span>
                      {b.matchedLine?.text && (
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          第 {b.matchedLine.pageNo} 页：{b.matchedLine.text}
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {q && searchHits.length > 0 && (
            <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ fontSize: 15 }}>匹配课时（{searchHits.length}）</strong>
              <div className="course-lesson-list">
                {searchHits.map((h) => (
                  <Link key={h.lessonId} to={`/courses/${h.mediaId}/lessons/${h.lessonId}`} className="course-lesson-row">
                    <CourseImg src={h.snapshotUrl} fallbackSrc={h.snapshotFallbackUrl} alt={h.lessonTitle} className="course-lesson-thumb" />
                    <div className="course-lesson-info">
                      <span className="course-lesson-title">{h.bookTitle} · {h.lessonTitle}</span>
                      {h.snippet && <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{h.snippet}</span>}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
