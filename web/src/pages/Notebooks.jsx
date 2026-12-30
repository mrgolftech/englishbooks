import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { cleanKidMeaning } from '../lib/kidText';
import { VolumeIcon } from '../components/Icons';
import '../styles/kids/shelf.css';
import '../styles/kids/subpages.css';

export default function Notebooks() {
  const { defaultNotebookId } = useAuth();
  const [notebooks, setNotebooks] = useState([]);
  const [activeId, setActiveId] = useState(() => defaultNotebookId || null);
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
      <div className="kids-subpage-fit">
        <audio ref={audioRef} preload="none" />
        <div className="kids-nb-topbar">
          <div className="kids-nb-topbar-left">
            <div className="kids-seg-tabs" role="tablist">
              <Link to="/notebooks" className="kids-seg-tab active" style={{ display: 'inline-flex', alignItems: 'center' }}>生词本</Link>
              <Link to="/review" className="kids-seg-tab" style={{ display: 'inline-flex', alignItems: 'center' }}>每日复习</Link>
            </div>
            <div className="kids-nb-chips" role="tablist" aria-label="生词本切换">
              {notebooks.map((nb) => (
                <button
                  key={nb.id}
                  type="button"
                  className={`kids-unit-pill ${activeId === nb.id ? 'active' : ''}`}
                  onClick={() => setActiveId(nb.id)}
                >
                  {nb.name} ({nb.itemCount})
                </button>
              ))}
            </div>
          </div>
          <div className="kids-nb-topbar-right">
            <form onSubmit={handleCreate} className="kids-nb-new-form">
              <input
                type="text"
                placeholder="新建词本名"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="kids-nb-new-input"
              />
              <button type="submit" className="kids-book-tool-btn">新建</button>
            </form>
            {activeNb && !activeNb.isDefault && (
              <button type="button" className="kids-nb-del" onClick={() => handleDeleteNb(activeNb)}>
                删词本
              </button>
            )}
          </div>
        </div>
        {msg && <div className="banner-err" style={{ fontSize: 12 }}>{msg}</div>}

        <section className="kids-nb-main" aria-label="单词列表">
          <div className="kids-pane-head" style={{ justifyContent: 'flex-start', gap: 10 }}>
            <strong style={{ fontSize: 15 }}>{activeNb?.name || '生词本'}（{items.length} 词）</strong>
            <span className="kids-pane-chip">点词加入自动同步复习</span>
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
                {items.map((it) => {
                  const km = cleanKidMeaning(it.zh);
                  return (
                    <article key={it.id} className="kids-nb-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <div style={{ minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 18, fontFamily: 'var(--font-en)', color: 'var(--kids-ink)' }}>{it.word}</strong>
                          {it.ipa && <span style={{ fontSize: 12, color: 'var(--kids-muted)' }}>/{it.ipa}/</span>}
                        </div>
                        {(it.audioPath || it.audioUrl) && (
                          <button type="button" className="kids-pill-btn icon-only" style={{ width: 40, minHeight: 40 }} onClick={() => playWord(it)} aria-label="播放发音">
                            <VolumeIcon size={16} style={{ color: 'var(--kids-blue)' }} />
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 13.5, fontWeight: 700, color: 'var(--kids-ink)', lineHeight: 1.4 }}>
                        {km.pos && <span className="kids-nb-pos">{km.pos}</span>}
                        <span>{km.zh || '暂无释义'}</span>
                      </div>
                      {it.contextSentence && (
                        <div className="kids-nb-sent">{it.contextSentence}</div>
                      )}
                      <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, paddingTop: 4 }}>
                        {it.bookId ? (
                          <Link to={`/read/${it.bookId}${it.pageNo ? `?page=${it.pageNo}` : ''}`} className="kids-nb-src">
                            {it.bookTitle || it.bookId}{it.pageNo ? ` P${it.pageNo}` : ''}
                          </Link>
                        ) : it.courseMediaId && it.courseLessonId ? (
                          <Link to={`/courses/${it.courseMediaId}/lessons/${it.courseLessonId}`} className="kids-nb-src">
                            {it.courseBookTitle || '启蒙课程'}
                          </Link>
                        ) : (
                          <span style={{ fontSize: 11.5, color: 'var(--kids-muted)' }}>手动添加</span>
                        )}
                        <button type="button" className="kids-nb-del" onClick={() => handleRemoveItem(it.id)} aria-label={`移除 ${it.word}`}>
                          移除
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    );
}
