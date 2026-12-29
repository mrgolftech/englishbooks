import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import KidsCategoryShelf from '../components/kids/KidsCategoryShelf';
import KidsCoursesHome from '../components/kids/KidsCoursesHome';

export default function Courses() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSection = searchParams.get('section') || '';
  const colParam = searchParams.get('col') || '';

  const [overview, setOverview] = useState(null);
  const [intensiveSeries, setIntensiveSeries] = useState([]);
  const [allCollections, setAllCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      apiFetch('/api/courses/overview'),
      apiFetch('/api/series').catch(() => ({ series: [] })),
      apiFetch('/api/courses/collections').catch(() => ({ items: [] })),
    ])
      .then(([ovRes, seriesRes, allColRes]) => {
        if (!active) return;
        setOverview(ovRes);
        setIntensiveSeries(seriesRes?.series || []);
        setAllCollections(allColRes?.items || []);
      })
      .catch((err) => {
        if (active) setError(err?.message || '加载课程概览失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const refreshOverview = () => {
      apiFetch('/api/courses/overview')
        .then((ovRes) => {
          if (active) setOverview(ovRes);
        })
        .catch(() => {});
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshOverview();
    };
    window.addEventListener('focus', refreshOverview);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshOverview);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (loading && !overview) {
    return (
      <div className="kids-root kids-loading-screen" role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在加载启蒙课程…</span>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="kids-root kids-loading-screen" role="alert">
        <span style={{ color: 'var(--danger)' }}>{error}</span>
      </div>
    );
  }

  if (rawSection && rawSection !== 'all') {
    return (
      <KidsCategoryShelf
        sectionSlug={rawSection}
        initialColSlug={colParam}
        allCollections={allCollections}
        intensiveSeries={intensiveSeries}
        onSelectCol={(slug) => updateQuery({ section: rawSection, col: slug })}
      />
    );
  }

  return (
    <KidsCoursesHome
      overview={overview}
      intensiveSeries={intensiveSeries}
      allCollections={allCollections}
    />
  );
}
