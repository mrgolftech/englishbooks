import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import KidsCourseBook from '../components/kids/KidsCourseBook';
import '../styles/kids/shelf.css';

export default function CourseBook() {
  const { mediaId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const chapter = searchParams.get('chapter') || 'all';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const qs = new URLSearchParams({ chapter, status: 'all' });
    apiFetch(`/api/courses/books/${encodeURIComponent(mediaId || '')}?${qs.toString()}`)
      .then((res) => {
        if (active) setData(res);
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
  }, [mediaId, chapter]);

  const setChapter = (val) => {
    const next = new URLSearchParams(searchParams);
    if (!val || val === 'all') next.delete('chapter');
    else next.set('chapter', val);
    setSearchParams(next, { replace: true });
  };

  if (loading && !data) {
    return (
      <div className="kids-root kids-loading-screen" role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在加载课程目录…</span>
      </div>
    );
  }

  if (error || !data?.book) {
    return (
      <div className="kids-root kids-loading-screen" role="alert">
        <span>{error || '课程不存在'}</span>
        <Link to="/courses" className="kids-pill-btn">返回启蒙课程</Link>
      </div>
    );
  }

  const { book, chapters, lessons = [] } = data;
  const backUrl = book.collectionIsSingle
    ? `/courses?section=${encodeURIComponent(book.sectionSlug)}`
    : `/courses?section=${encodeURIComponent(book.sectionSlug)}&col=${encodeURIComponent(book.collectionSlug)}`;

  return (
    <KidsCourseBook
      book={book}
      chapters={chapters}
      lessons={lessons}
      activeChapter={chapter}
      onSelectChapter={setChapter}
      backUrl={backUrl}
    />
  );
}
