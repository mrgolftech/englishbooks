import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api/client';
import { VolumeIcon } from '../components/Icons';
import { useViewport } from '../hooks/useViewport';

export default function Notebooks() {
  const { isKidsLandscape } = useViewport();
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

  if (isKidsLandscape) {
    return (
      <div className="kids-subpage-fit">
        <audio ref={audioRef} preload="none" />
        <div className="kids-nb-layout">
          <aside className="kids-pane-card" aria-label="生词本列表">
            <div className="kids-sp-modes" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }} role="tablist">
              <Link to="/notebooks" className="kids-sp-mode-btn active" style={{ textAlign: 'center', lineHeight: '30px' }}>生词本</Link>
              <Link to="/review" className="kids-sp-mode-btn" style={{ textAlign: 'center', lineHeight: '30px' }}>间隔复习</Link>
            </div>
            <div className="kids-pane-scroll">
              {notebooks.map((nb) => (
                <button
                  key={nb.id}
                  type="button"
                  className={`kids-shelf-nav-item ${activeId === nb.id ? 'active' : ''}`}
                  style={{ minHeight: 38, padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}
                  onClick={() => setActiveId(nb.id)}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{nb.name}</span>
                  <em style={{ fontStyle: 'normal', fontSize: 11.5, opacity: 0.78 }}>{nb.itemCount}</em>
                </button>
              ))}
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <input
                type="text"
                placeholder="新建生词本..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 34,
                  padding: '0 9px',
                  borderRadius: 9,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-page)',
                  fontSize: 12.5,
                }}
              />
              <button type="submit" className="btn-primary btn-sm" style={{ minHeight: 34, padding: '0 10px' }}>新建</button>
            </form>
            {activeNb && !activeNb.isDefault && (
              <button type="button" className="btn-danger btn-sm" style={{ width: '100%', minHeight: 32 }} onClick={() => handleDeleteNb(activeNb)}>
                删除「{activeNb.name}」
              </button>
            )}
            {msg && <div className="banner-err" style={{ fontSize: 12 }}>{msg}</div>}
          </aside>

          <section className="kids-pane-card" aria-label="单词列表">
            <div className="kids-pane-head">
              <strong style={{ fontSize: 14 }}>{activeNb?.name || '生词本'}（{items.length} 词）</strong>
              <span style={{ fontSize: 11.5, color: 'var(--kids-muted)' }}>点词加入自动同步复习</span>
            </div>
            <div className="kids-pane-scroll">
              {loading ? (
                <div className="kids-loading-inline" role="status" aria-live="polite">
                  <span className="lr-spinner" aria-hidden="true" />
                  <span>正在加载生词…</span>
                </div>
              ) : items.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--kids-muted)', fontSize: 13 }}>
                  当前生词本暂无单词，在阅读器点击任意英文词即可加入。
                </div>
              ) : (
                <div className="kids-nb-grid">
                  {items.map((it) => (
                    <article key={it.id} style={{ background: 'var(--bg-page)', border: '1px solid var(--kids-border)', borderRadius: 12, padding: '9px 11px', display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ fontSize: 16, fontFamily: 'var(--font-en)' }}>{it.word}</strong>
                          {it.ipa && <span style={{ marginLeft: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>/{it.ipa}/</span>}
                        </div>
                        {(it.audioPath || it.audioUrl) && (
                          <button type="button" className="btn-secondary btn-sm" style={{ minHeight: 30, padding: '0 8px' }} onClick={() => playWord(it)} aria-label="播放发音">
                            <VolumeIcon size={14} />
                          </button>
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-primary)', lineHeight: 1.4 }}>{it.zh || '暂无释义'}</div>
                      {it.contextSentence && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', background: 'var(--bg-subtle)', padding: '4px 7px', borderRadius: 6, lineHeight: 1.35 }}>
                          {it.contextSentence}
                        </div>
                      )}
                      <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, paddingTop: 4 }}>
                        {it.bookId ? (
                          <Link to={`/read/${it.bookId}${it.pageNo ? `?page=${it.pageNo}` : ''}`} style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {it.bookTitle || it.bookId}{it.pageNo ? ` P${it.pageNo}` : ''}
                          </Link>
                        ) : it.courseMediaId && it.courseLessonId ? (
                          <Link to={`/courses/${it.courseMediaId}/lessons/${it.courseLessonId}`} style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {it.courseBookTitle || '启蒙课程'}
                          </Link>
                        ) : (
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>自定义录入</span>
                        )}
                        <button type="button" className="btn-danger btn-sm" style={{ minHeight: 26, padding: '0 8px', fontSize: 11.5, flexShrink: 0 }} onClick={() => handleRemoveItem(it.id)}>
                          移除
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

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
