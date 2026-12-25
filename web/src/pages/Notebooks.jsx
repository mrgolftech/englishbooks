import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api/client';
import { VolumeIcon } from '../components/Icons';

export default function Notebooks() {
  const [notebooks, setNotebooks] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [items, setItems] = useState([]);
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const audioRef = useRef(null);

  const loadNotebooks = useCallback(async () => {
    const res = await apiFetch('/api/user/notebooks');
    const list = res.notebooks || [];
    setNotebooks(list);
    setActiveId((prev) => (prev && list.some((n) => n.id === prev) ? prev : list[0]?.id || null));
  }, []);

  useEffect(() => {
    loadNotebooks().finally(() => setLoading(false));
  }, [loadNotebooks]);

  useEffect(() => {
    if (!activeId) return;
    let active = true;
    apiFetch(`/api/user/notebooks/${activeId}/items`).then((res) => {
      if (active) setItems(res.items || []);
    });
    return () => {
      active = false;
    };
  }, [activeId]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setMsg('');
    const res = await apiFetch('/api/user/notebooks', {
      method: 'POST',
      body: { name: newName.trim() },
    });
    setNewName('');
    await loadNotebooks();
    if (res.notebook?.id) setActiveId(res.notebook.id);
  };

  const handleDeleteNb = async (nb) => {
    if (nb.isDefault) return;
    await apiFetch(`/api/user/notebooks/${nb.id}`, { method: 'DELETE' });
    await loadNotebooks();
  };

  const handleRemoveItem = async (itemId) => {
    setItems((prev) => prev.filter((x) => x.id !== itemId));
    await apiFetch(`/api/user/notebooks/${activeId}/items/${itemId}`, { method: 'DELETE' });
    loadNotebooks();
  };

  const playWord = (it) => {
    const src = it.audioPath ? mediaUrl(it.audioPath) : it.audioUrl || it.audioFallbackUrl;
    if (!src || !audioRef.current) return;
    audioRef.current.src = src;
    audioRef.current.play().catch(() => {});
  };

  const activeNb = notebooks.find((n) => n.id === activeId);

  return (
    <div className="page-wrap">
      <audio ref={audioRef} preload="none" />
      <header className="page-head">
        <div>
          <h1>生词本</h1>
          <p>点词加入生词本后会自动进入智能复习计划</p>
        </div>
        <div className="vocab-seg-switch" role="tablist" aria-label="词汇模块切换">
          <Link to="/notebooks" className="vocab-seg-btn active" role="tab" aria-selected="true">生词本</Link>
          <Link to="/review" className="vocab-seg-btn" role="tab" aria-selected="false">间隔复习</Link>
        </div>
      </header>

      <div className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="series-bar">
          {notebooks.map((nb) => (
            <button
              key={nb.id}
              type="button"
              className={`series-pill ${activeId === nb.id ? 'active' : ''}`}
              onClick={() => setActiveId(nb.id)}
            >
              <span>{nb.name}</span>
              <em>{nb.itemCount}</em>
            </button>
          ))}
        </div>

        <form onSubmit={handleCreate} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            type="text"
            placeholder="新建生词本名称，如：高频动词"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            style={{
              flex: '1 1 220px',
              minHeight: 40,
              padding: '0 12px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-page)',
            }}
          />
          <button type="submit" className="btn-secondary">新建生词本</button>
          {activeNb && !activeNb.isDefault && (
            <button type="button" className="btn-danger" onClick={() => handleDeleteNb(activeNb)}>
              删除当前生词本
            </button>
          )}
        </form>
        {msg && <div className="banner-err">{msg}</div>}
      </div>

      {loading ? (
        <div className="panel-card">正在加载生词...</div>
      ) : items.length === 0 ? (
        <div className="shelf-empty">当前生词本暂无单词，在阅读器中点击任意英文单词即可加入。</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
          {items.map((it) => (
            <article key={it.id} className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 18 }}>{it.word}</strong>
                  {it.ipa && <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--text-muted)' }}>/{it.ipa}/</span>}
                </div>
                {(it.audioPath || it.audioUrl) && (
                  <button type="button" className="btn-secondary btn-sm" onClick={() => playWord(it)} aria-label="播放发音">
                    <VolumeIcon size={15} />
                  </button>
                )}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>{it.zh || '暂无释义'}</div>
              {it.contextSentence && (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', background: 'var(--bg-subtle)', padding: '6px 8px', borderRadius: 6 }}>
                  {it.contextSentence}
                </div>
              )}
              <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 6 }}>
                {it.bookId ? (
                  <Link to={`/read/${it.bookId}${it.pageNo ? `?page=${it.pageNo}` : ''}`} style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
                    出处：{it.bookTitle || it.bookId}{it.pageNo ? ` P${it.pageNo}` : ''}
                  </Link>
                ) : it.courseMediaId && it.courseLessonId ? (
                  <Link to={`/courses/${it.courseMediaId}/lessons/${it.courseLessonId}`} style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
                    课程：{it.courseBookTitle || '启蒙课程'}{it.courseLessonTitle ? ` · ${it.courseLessonTitle}` : ''}
                  </Link>
                ) : (
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>自定义录入</span>
                )}
                <button type="button" className="btn-danger btn-sm" onClick={() => handleRemoveItem(it.id)}>
                  移除
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
