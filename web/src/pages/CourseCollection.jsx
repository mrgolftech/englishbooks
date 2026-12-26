import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import CourseImg from '../components/CourseImg';
import { ArrowLeftIcon } from '../components/Icons';
import { useViewport } from '../hooks/useViewport';

export default function CourseCollection() {
  const { slug } = useParams();
  const { isKidsLandscape } = useViewport();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiFetch(`/api/courses/collections/${encodeURIComponent(slug || '')}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err?.message || '加载系列合集失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className={isKidsLandscape ? 'kids-root kids-loading-screen' : 'page-wrap lr-loading-box'} role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在加载系列分册…</span>
      </div>
    );
  }
  if (error || !data?.collection) {
    return (
      <div className="page-wrap">
        <div className="panel-card">
          <p>{error || '系列不存在'}</p>
          <Link to="/courses" className="btn-secondary">返回启蒙课程</Link>
        </div>
      </div>
    );
  }

  const { collection, books } = data;

  if (isKidsLandscape) {
    return (
      <Navigate
        to={`/courses?section=${encodeURIComponent(collection.sectionSlug)}&col=${encodeURIComponent(collection.slug)}`}
        replace
      />
    );
  }

  return (
    <div className="page-wrap">
      <nav className="course-breadcrumb" aria-label="面包屑">
        <Link to={`/courses?section=${collection.sectionSlug}`} className="btn-secondary btn-sm">
          <ArrowLeftIcon size={16} />
          <span>{collection.sectionTitle || '启蒙课程'}</span>
        </Link>
        <span>/</span>
        <span>{collection.title}</span>
      </nav>

      <section className="panel-card course-hero">
        <CourseImg src={collection.coverUrl} fallbackSrc={collection.coverFallbackUrl} alt={collection.title} className="course-hero-cover" />
        <div className="course-hero-body">
          <div className="course-filter-bar">
            <h1 style={{ margin: 0, fontSize: 22 }}>{collection.title}</h1>
            {collection.stepLabel && <span className="course-pill step">{collection.stepLabel}</span>}
            {collection.role === 'core' && <span className="course-pill core">核心主线</span>}
          </div>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>{collection.subtitle}</p>
          <div className="course-lesson-tags">
            <span className="course-tag-chip">{collection.bookCount} 册分辑</span>
            <span className="course-tag-chip">{collection.lessonCount} 课时</span>
            {(collection.ageTracks || []).map((a) => (
              <span key={a} className="course-tag-chip">{a}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="course-card-grid" aria-label="分册列表">
        {books.map((b) => {
          const pct = b.lessonCount > 0 ? Math.round((b.completedLessons / b.lessonCount) * 100) : 0;
          return (
            <Link key={b.mediaId} to={`/courses/${b.mediaId}`} className="course-card">
              <div className="course-card-cover-wrap">
                <CourseImg src={b.coverUrl} fallbackSrc={b.coverFallbackUrl} alt={b.title} className="course-card-cover" />
                <div className="course-badge-row">
                  <span className="course-pill">{b.lessonCount} 课</span>
                  {b.examCount > 0 && <span className="course-pill step">含测验</span>}
                </div>
              </div>
              <div className="course-card-body">
                <h3 className="course-card-title">{b.title}</h3>
                {b.promoHighlight && <p className="course-card-sub">{b.promoHighlight}</p>}
                <div className="course-card-meta">
                  {b.videoCount > 0 && <span>视频 {b.videoCount}</span>}
                  {b.pointReadCount > 0 && <span>点读 {b.pointReadCount}</span>}
                  {b.dubbingCount > 0 && <span>配音 {b.dubbingCount}</span>}
                  {b.studiedLessons > 0 && <span>已学 {b.completedLessons}/{b.lessonCount}</span>}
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
    </div>
  );
}
