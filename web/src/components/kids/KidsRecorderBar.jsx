import { useEffect, useRef, useState } from 'react';
import { CloseIcon, MicIcon, PauseIcon, PlayIcon, ReplayIcon } from '../Icons';

export default function KidsRecorderBar({ open, onClose, onPlayReference, pageKey }) {
  const [recording, setRecording] = useState(false);
  const [playingMine, setPlayingMine] = useState(false);
  const [recordUrl, setRecordUrl] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const mineAudioRef = useRef(null);

  useEffect(() => {
    setRecordUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setErrMsg('');
    setPlayingMine(false);
  }, [pageKey]);

  useEffect(() => {
    return () => {
      try {
        recorderRef.current?.stop();
      } catch {
        // ignore stop error
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setRecordUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
    };
  }, []);

  if (!open) return null;

  const startRec = async () => {
    setErrMsg('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrMsg('当前浏览器暂不支持录音');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setRecording(false);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setErrMsg('未获得麦克风权限，请在系统设置中允许录音');
    }
  };

  const stopRec = () => {
    try {
      recorderRef.current?.stop();
    } catch {
      setRecording(false);
    }
  };

  const togglePlayMine = () => {
    const el = mineAudioRef.current;
    if (!el || !recordUrl) return;
    if (playingMine) {
      el.pause();
      setPlayingMine(false);
    } else {
      el.currentTime = 0;
      el.play().then(() => setPlayingMine(true)).catch(() => setPlayingMine(false));
    }
  };

  return (
    <div className="kids-rec-bar" role="region" aria-label="跟读录音栏">
      <audio ref={mineAudioRef} src={recordUrl || undefined} onEnded={() => setPlayingMine(false)} />
      <button
        type="button"
        className={`kids-pill-btn ${recording ? 'active' : ''}`}
        style={{ background: recording ? '#ef4444' : undefined, borderColor: recording ? '#ef4444' : undefined }}
        onClick={recording ? stopRec : startRec}
      >
        <MicIcon size={16} />
        <span>{recording ? '停止录音' : recordUrl ? '重录' : '开始跟读'}</span>
      </button>
      {recordUrl && (
        <button type="button" className="kids-pill-btn" onClick={togglePlayMine}>
          {playingMine ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
          <span>{playingMine ? '暂停' : '听自己'}</span>
        </button>
      )}
      {onPlayReference && (
        <button type="button" className="kids-pill-btn" onClick={onPlayReference}>
          <ReplayIcon size={15} />
          <span>听原声</span>
        </button>
      )}
      {errMsg && <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 700 }}>{errMsg}</span>}
      <button type="button" className="kids-pill-btn icon-only" style={{ width: 34, minHeight: 34 }} onClick={onClose} aria-label="关闭录音栏">
        <CloseIcon size={15} />
      </button>
    </div>
  );
}
