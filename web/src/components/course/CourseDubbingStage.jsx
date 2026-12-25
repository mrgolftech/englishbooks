import { useCallback, useEffect, useRef, useState } from 'react';
import { MicIcon, PauseIcon, PlayIcon, VolumeIcon } from '../Icons';

export default function CourseDubbingStage({ lesson, onWordClick, onProgress }) {
  const lines = lesson.dubbingTimeline || [];
  const hasBgAudio = Boolean(lesson.bgAudio?.url || lesson.bgAudio?.fallbackUrl);
  const [trackMode, setTrackMode] = useState(hasBgAudio ? 'bg' : 'orig');
  const [videoSrc, setVideoSrc] = useState(lesson.video?.url || lesson.video?.fallbackUrl || '');
  const [bgSrc, setBgSrc] = useState(lesson.bgAudio?.url || lesson.bgAudio?.fallbackUrl || '');
  const [activeIdx, setActiveIdx] = useState(-1);
  const [recordingIdx, setRecordingIdx] = useState(-1);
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
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    segEndRef.current = null;
    setRecordingIdx(-1);
  }, []);

  useEffect(() => {
    setVideoSrc(lesson.video?.url || lesson.video?.fallbackUrl || '');
    setBgSrc(lesson.bgAudio?.url || lesson.bgAudio?.fallbackUrl || '');
    setActiveIdx(-1);
    setRecordingIdx(-1);
    setRecError('');
    setRecordings((prev) => {
      Object.values(prev).forEach((u) => URL.revokeObjectURL(u));
      return {};
    });
    return () => {
      stopAll();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [lesson.lessonId, lesson.video, lesson.bgAudio, stopAll]);

  const playSegment = useCallback(
    async (idx, modeOverride = null, customAudioUrl = '') => {
      const line = lines[idx];
      const v = videoRef.current;
      if (!line || !v) return;
      stopAll();
      setActiveIdx(idx);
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
        if (customAudioUrl && playbackRef.current) {
          playbackRef.current.src = customAudioUrl;
          playbackRef.current.currentTime = 0;
          await playbackRef.current.play().catch(() => {});
        }
      } catch {
        // ignore autoplay block
      }
    },
    [lines, stopAll, trackMode, hasBgAudio]
  );

  const startRecordingLine = async (idx) => {
    const line = lines[idx];
    if (!line) return;
    setRecError('');
    if (recordingIdx === idx) {
      stopAll();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecError('当前浏览器环境不支持网页录音（HTTPS 或 localhost 下可用），可继续使用伴奏跟读。');
      return;
    }
    try {
      const stream = streamRef.current || (await navigator.mediaDevices.getUserMedia({ audio: true }));
      streamRef.current = stream;
      const chunks = [];
      const mr = new MediaRecorder(stream);
      recorderRef.current = mr;
      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      mr.onstop = () => {
        if (chunks.length > 0) {
          const blobUrl = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || 'audio/webm' }));
          setRecordings((prev) => {
            if (prev[idx]) URL.revokeObjectURL(prev[idx]);
            return { ...prev, [idx]: blobUrl };
          });
          onProgress?.({ lastMode: 'dub', completed: true });
        }
        setRecordingIdx(-1);
      };
      await playSegment(idx, 'bg');
      setRecordingIdx(idx);
      mr.start();
    } catch {
      setRecError('未获取到麦克风权限，请允许浏览器访问麦克风后再试。');
    }
  };

  const handleVideoTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    if (segEndRef.current !== null && t >= segEndRef.current) {
      stopAll();
      return;
    }
    const idx = lines.findIndex((l) => t >= l.start && t <= l.end + 0.12);
    if (idx >= 0 && idx !== activeIdx) setActiveIdx(idx);
  };

  return (
    <div className="cl-stage-card">
      {hasBgAudio && (
        <audio
          ref={bgRef}
          src={bgSrc}
          preload="metadata"
          referrerPolicy="no-referrer"
          onError={() => {
            if (lesson.bgAudio?.fallbackUrl && bgSrc !== lesson.bgAudio.fallbackUrl) {
              setBgSrc(lesson.bgAudio.fallbackUrl);
            }
          }}
        />
      )}
      <audio ref={playbackRef} preload="none" />

      <video
        ref={videoRef}
        src={videoSrc}
        poster={lesson.snapshot?.url || lesson.snapshot?.fallbackUrl || undefined}
        controls
        playsInline
        muted={trackMode === 'bg' && hasBgAudio}
        referrerPolicy="no-referrer"
        className="cl-video-el"
        onTimeUpdate={handleVideoTimeUpdate}
        onPause={() => bgRef.current?.pause()}
        onError={() => {
          if (lesson.video?.fallbackUrl && videoSrc !== lesson.video.fallbackUrl) {
            setVideoSrc(lesson.video.fallbackUrl);
          }
        }}
      />

      <div className="cl-controls">
        <div className="course-filter-bar">
          <button
            type="button"
            className={`course-tab-btn ${trackMode === 'orig' ? 'active' : ''}`}
            onClick={() => { stopAll(); setTrackMode('orig'); }}
          >
            <VolumeIcon size={15} /> 原声示范
          </button>
          {hasBgAudio && (
            <button
              type="button"
              className={`course-tab-btn ${trackMode === 'bg' ? 'active' : ''}`}
              onClick={() => { stopAll(); setTrackMode('bg'); }}
            >
              <MicIcon size={15} /> 伴奏配音
            </button>
          )}
        </div>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          共 {lines.length} 句 · 已录 {Object.keys(recordings).length} 句（录音仅保留在本机当前页）
        </span>
      </div>

      {recError && <div className="course-tip-box" style={{ color: 'var(--danger)' }}>{recError}</div>}

      <div className="cl-srt-list" style={{ maxHeight: 340 }}>
        {lines.map((line, idx) => {
          const isRec = recordingIdx === idx;
          const myUrl = recordings[idx];
          return (
            <div key={idx} className={`cl-dub-row ${activeIdx === idx ? 'active' : ''}`}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, fontFamily: 'var(--font-en)' }}>
                  {line.en.split(/([A-Za-z]+(?:['’][A-Za-z]+)?)/g).map((part, pIdx) =>
                    /^[A-Za-z]+(?:['’][A-Za-z]+)?$/.test(part) ? (
                      <button
                        key={pIdx}
                        type="button"
                        className="cl-word-btn"
                        onClick={() => onWordClick?.(part.replace(/^['’]+|['’]+$/g, ''), line.en)}
                      >
                        {part}
                      </button>
                    ) : (
                      <span key={pIdx}>{part}</span>
                    )
                  )}
                </div>
                {line.cn && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{line.cn}</div>}
              </div>
              <div className="course-filter-bar">
                <button type="button" className="btn-secondary btn-sm" onClick={() => playSegment(idx, 'orig')} title="听原声示范">
                  <PlayIcon size={14} /> 原声
                </button>
                <button
                  type="button"
                  className={isRec ? 'btn-danger btn-sm' : 'btn-primary btn-sm'}
                  onClick={() => startRecordingLine(idx)}
                >
                  {isRec ? <PauseIcon size={14} /> : <MicIcon size={14} />}
                  <span>{isRec ? '停止' : myUrl ? '重录' : '配音'}</span>
                </button>
                {myUrl && (
                  <button type="button" className="btn-secondary btn-sm" onClick={() => playSegment(idx, 'bg', myUrl)}>
                    回放
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
