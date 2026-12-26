import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftIcon, ArrowRightIcon, MicIcon, PauseIcon, PlayIcon, VolumeIcon } from '../Icons';

export default function KidsDubbingStage({
  book,
  lesson,
  availableModes = [],
  onSelectMode,
  onWordClick,
  onProgress,
}) {
  const lines = lesson.dubbingTimeline || [];
  const hasBgAudio = Boolean(lesson.bgAudio?.url || lesson.bgAudio?.fallbackUrl);
  const [trackMode, setTrackMode] = useState(hasBgAudio ? 'bg' : 'orig');
  const [videoSrc, setVideoSrc] = useState(lesson.video?.url || lesson.video?.fallbackUrl || '');
  const [bgSrc, setBgSrc] = useState(lesson.bgAudio?.url || lesson.bgAudio?.fallbackUrl || '');
  const [lineIdx, setLineIdx] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recordings, setRecordings] = useState({});
  const [recError, setRecError] = useState('');

  const videoRef = useRef(null);
  const bgRef = useRef(null);
  const playbackRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const segEndRef = useRef(null);

  const stopAll = useCallback(() => {
    videoRef.current?.pause();
    bgRef.current?.pause();
    playbackRef.current?.pause();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
    segEndRef.current = null;
    setRecording(false);
  }, []);

  useEffect(() => {
    setVideoSrc(lesson.video?.url || lesson.video?.fallbackUrl || '');
    setBgSrc(lesson.bgAudio?.url || lesson.bgAudio?.fallbackUrl || '');
    setLineIdx(0);
    setRecError('');
    setRecordings((prev) => {
      Object.values(prev).forEach((u) => URL.revokeObjectURL(u));
      return {};
    });
    return () => {
      stopAll();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [lesson.lessonId, lesson.video, lesson.bgAudio, stopAll]);

  const playSegment = useCallback(
    async (idx, modeOverride = null, customUrl = '') => {
      const line = lines[idx];
      const v = videoRef.current;
      if (!line || !v) return;
      stopAll();
      setLineIdx(idx);
      const useBg = (modeOverride || trackMode) === 'bg' && hasBgAudio;
      v.muted = useBg;
      v.currentTime = Math.max(0, line.start || 0);
      segEndRef.current = line.end > line.start ? line.end : null;
      try {
        await v.play();
        if (useBg && bgRef.current) {
          bgRef.current.currentTime = Math.max(0, line.start || 0);
          await bgRef.current.play().catch(() => {});
        }
        if (customUrl && playbackRef.current) {
          playbackRef.current.src = customUrl;
          playbackRef.current.currentTime = 0;
          await playbackRef.current.play().catch(() => {});
        }
      } catch {
        // ignore autoplay block
      }
    },
    [lines, stopAll, trackMode, hasBgAudio]
  );

  const toggleRecord = async () => {
    const line = lines[lineIdx];
    if (!line) return;
    setRecError('');
    if (recording) { stopAll(); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecError('当前环境暂不支持录音，可直接用伴奏跟读');
      return;
    }
    try {
      const stream = streamRef.current || (await navigator.mediaDevices.getUserMedia({ audio: true }));
      streamRef.current = stream;
      const chunks = [];
      const mr = new MediaRecorder(stream);
      recorderRef.current = mr;
      mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      mr.onstop = () => {
        if (chunks.length > 0) {
          const blobUrl = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || 'audio/webm' }));
          setRecordings((prev) => {
            if (prev[lineIdx]) URL.revokeObjectURL(prev[lineIdx]);
            return { ...prev, [lineIdx]: blobUrl };
          });
          onProgress?.({ lastMode: 'dub', completed: true });
        }
        setRecording(false);
      };
      await playSegment(lineIdx, 'bg');
      setRecording(true);
      mr.start();
    } catch {
      setRecError('未获得麦克风权限，请在系统设置中允许录音');
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    if (segEndRef.current !== null && v.currentTime >= segEndRef.current) stopAll();
  };

  const curLine = lines[Math.min(lineIdx, Math.max(0, lines.length - 1))] || null;
  const myUrl = recordings[lineIdx];
  const shortLabel = { read: '阅读', dub: '配音', video: '动画', words: '单词', exam: '练习' };

  return (
    <div className="kids-root kids-sp-shell">
      {hasBgAudio && (
        <audio
          ref={bgRef}
          src={bgSrc}
          preload="metadata"
          referrerPolicy="no-referrer"
          onError={() => { if (lesson.bgAudio?.fallbackUrl && bgSrc !== lesson.bgAudio.fallbackUrl) setBgSrc(lesson.bgAudio.fallbackUrl); }}
        />
      )}
      <audio ref={playbackRef} preload="none" />

      <header className="kids-sp-bar">
        <div className="kids-sp-bar-left">
          <Link to={`/courses/${book.mediaId}`} className="kids-back-btn">
            <ArrowLeftIcon size={17} />
            <span>目录</span>
          </Link>
          <span className="kids-sp-title">{lesson.title}</span>
          {availableModes.length > 1 && (
            <div className="kids-sp-modes">
              {availableModes.map((m) => (
                <button key={m.key} type="button" className={`kids-sp-mode-btn ${m.key === 'dub' ? 'active' : ''}`} onClick={() => onSelectMode(m.key)}>
                  {shortLabel[m.key] || m.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="kids-sp-bar-right">
          <button type="button" className={`kids-sp-mode-btn ${trackMode === 'orig' ? 'active' : ''}`} onClick={() => { stopAll(); setTrackMode('orig'); }}>
            <VolumeIcon size={13} /> 原声
          </button>
          {hasBgAudio && (
            <button type="button" className={`kids-sp-mode-btn ${trackMode === 'bg' ? 'active' : ''}`} onClick={() => { stopAll(); setTrackMode('bg'); }}>
              <MicIcon size={13} /> 伴奏
            </button>
          )}
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--kids-muted)' }}>
            {lines.length ? `${lineIdx + 1}/${lines.length}` : '0/0'}
          </span>
        </div>
      </header>

      <main className="kids-dub-main">
        <div className="kids-dub-video-wrap">
          <video
            ref={videoRef}
            src={videoSrc}
            poster={lesson.snapshot?.url || lesson.snapshot?.fallbackUrl || undefined}
            playsInline
            muted={trackMode === 'bg' && hasBgAudio}
            referrerPolicy="no-referrer"
            className="kids-vid-el"
            onTimeUpdate={handleTimeUpdate}
            onPause={() => bgRef.current?.pause()}
            onError={() => { if (lesson.video?.fallbackUrl && videoSrc !== lesson.video.fallbackUrl) setVideoSrc(lesson.video.fallbackUrl); }}
          />
        </div>

        <section className="kids-dub-card">
          {!curLine ? (
            <div style={{ color: 'var(--kids-muted)' }}>本课暂无配音台词</div>
          ) : (
            <>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--kids-blue)', marginBottom: 6 }}>
                  第 {lineIdx + 1} 句 · 已录 {Object.keys(recordings).length}/{lines.length} 句
                </div>
                <div style={{ fontSize: 19, fontWeight: 800, fontFamily: 'var(--font-en)', lineHeight: 1.4 }}>
                  {curLine.en.split(/([A-Za-z]+(?:['’][A-Za-z]+)?)/g).map((part, pIdx) =>
                    /^[A-Za-z]+(?:['’][A-Za-z]+)?$/.test(part) ? (
                      <button key={pIdx} type="button" className="cl-word-btn" onClick={() => onWordClick?.(part.replace(/^['’]+|['’]+$/g, ''), curLine.en)}>
                        {part}
                      </button>
                    ) : (
                      <span key={pIdx}>{part}</span>
                    )
                  )}
                </div>
                {curLine.cn && <div style={{ fontSize: 13, color: 'var(--kids-muted)', marginTop: 6 }}>{curLine.cn}</div>}
                {recError && <div style={{ fontSize: 12, color: 'var(--danger)', marginTop: 6 }}>{recError}</div>}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="kids-pill-btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => playSegment(lineIdx, 'orig')}>
                    <PlayIcon size={15} /> 原声示范
                  </button>
                  <button
                    type="button"
                    className="kids-pill-btn active"
                    style={{ flex: 1, justifyContent: 'center', background: recording ? '#dc2626' : undefined, borderColor: recording ? '#dc2626' : undefined }}
                    onClick={toggleRecord}
                  >
                    {recording ? <PauseIcon size={15} /> : <MicIcon size={15} />}
                    <span>{recording ? '停止' : myUrl ? '重录' : '配音'}</span>
                  </button>
                  {myUrl && (
                    <button type="button" className="kids-pill-btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => playSegment(lineIdx, 'bg', myUrl)}>
                      回放
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <button type="button" className="kids-pill-btn" style={{ minHeight: 34 }} disabled={lineIdx <= 0} onClick={() => { stopAll(); setLineIdx((i) => Math.max(0, i - 1)); }}>
                    <ArrowLeftIcon size={14} /> 上一句
                  </button>
                  <button type="button" className="kids-pill-btn" style={{ minHeight: 34 }} disabled={lineIdx >= lines.length - 1} onClick={() => { stopAll(); setLineIdx((i) => Math.min(lines.length - 1, i + 1)); }}>
                    下一句 <ArrowRightIcon size={14} />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
