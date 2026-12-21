import React, { useEffect, useId, useRef, useState } from 'react';
import { Pause, Play, Repeat, RotateCcw, Volume2 } from 'lucide-react';
import { resolveAssetUrl, speakChinese, type AudioSpeed } from '../utils/audioEngine';
import { useLearner } from '../context/LearnerContext';
import { tr } from '../utils/i18n';

interface AudioTrackPlayerProps {
  src?: string | null;
  fallbackText?: string;
  onPlayed?: () => void;
  compact?: boolean;
}

const SPEEDS: AudioSpeed[] = [0.75, 1, 1.25];

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function AudioTrackPlayer({
  src,
  fallbackText,
  onPlayed,
  compact = false,
}: AudioTrackPlayerProps) {
  const { audioSpeed, setAudioSpeed, uiLang } = useLearner();
  const instanceId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const firedPlayedRef = useRef(false);

  const baseResolved = src ? resolveAssetUrl(src) : null;
  // Isolate Chrome's HTTP media cache per AudioTrackPlayer instance so two players
  // referencing the same MP3 (e.g. pre_listening + dialogue) never collide with ERR_CACHE_OPERATION_NOT_SUPPORTED.
  const effectiveSrc = baseResolved
    ? `${baseResolved}${baseResolved.includes('?') ? '&' : '?'}inst=${instanceId}_${retryCount}`
    : null;

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setRetryCount(0);
    firedPlayedRef.current = false;
  }, [baseResolved]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = audioSpeed;
    }
  }, [audioSpeed]);

  const markPlayedOnce = () => {
    if (!firedPlayedRef.current) {
      firedPlayedRef.current = true;
      onPlayed?.();
    }
  };

  const pauseOtherAudios = (currentEl: HTMLAudioElement) => {
    document.querySelectorAll('audio').forEach((other) => {
      if (other !== currentEl && !other.paused) {
        other.pause();
      }
    });
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !effectiveSrc) {
      if (fallbackText) {
        speakChinese(fallbackText, audioSpeed);
        markPlayedOnce();
      }
      return;
    }
    if (playing) {
      el.pause();
    } else {
      pauseOtherAudios(el);
      el.playbackRate = audioSpeed;
      if (el.readyState === 0) {
        el.load();
      }
      el.play()
        .then(() => markPlayedOnce())
        .catch((err) => {
          if (err?.name !== 'AbortError') {
            if (retryCount < 1) {
              setRetryCount((c) => c + 1);
            } else if (fallbackText) {
              speakChinese(fallbackText, audioSpeed);
              markPlayedOnce();
            }
          }
        });
    }
  };

  const restart = () => {
    const el = audioRef.current;
    if (!el || !effectiveSrc) return;
    pauseOtherAudios(el);
    el.currentTime = 0;
    setCurrentTime(0);
    el.playbackRate = audioSpeed;
    el.play()
      .then(() => markPlayedOnce())
      .catch((err) => {
        if (err?.name !== 'AbortError' && fallbackText) {
          speakChinese(fallbackText, audioSpeed);
        }
      });
  };

  // Pure TTS fallback ONLY when no MP3 src is provided at all
  if (!effectiveSrc) {
    return (
      <div className="audio-bar" style={compact ? { padding: '6px 10px' } : undefined}>
        <button
          type="button"
          className="primary icon-only"
          onClick={() => {
            if (fallbackText) {
              speakChinese(fallbackText, audioSpeed);
              markPlayedOnce();
            }
          }}
          aria-label={tr(uiLang, 'Phát âm thanh', 'Play audio')}
        >
          <Volume2 size={15} />
        </button>
        <div style={{ flex: 1 }} />
        <button
          type="button"
          className="sm"
          onClick={() => {
            const nextIdx = (SPEEDS.indexOf(audioSpeed) + 1) % SPEEDS.length;
            setAudioSpeed(SPEEDS[nextIdx]);
          }}
          title={tr(uiLang, 'Đổi tốc độ đọc', 'Change playback speed')}
        >
          {audioSpeed}x
        </button>
      </div>
    );
  }

  return (
    <div
      className="audio-bar"
      style={{ position: 'relative', ...(compact ? { padding: '6px 10px' } : {}) }}
    >
      <audio
        ref={audioRef}
        src={effectiveSrc}
        preload="metadata"
        loop={loop}
        onPlay={() => {
          setPlaying(true);
          markPlayedOnce();
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) setDuration(dur);
        }}
        onDurationChange={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) setDuration(dur);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onError={() => {
          // Retry once with a fresh cache key instead of destroying the seek bar!
          if (retryCount < 1) {
            setRetryCount((c) => c + 1);
          }
        }}
      />

      <button
        type="button"
        className="primary icon-only"
        onClick={togglePlay}
        aria-label={playing ? tr(uiLang, 'Tạm dừng', 'Pause') : tr(uiLang, 'Phát', 'Play')}
      >
        {playing ? <Pause size={15} /> : <Play size={15} />}
      </button>

      <button
        type="button"
        className="ghost icon-only"
        onClick={restart}
        aria-label={tr(uiLang, 'Phát lại từ đầu', 'Restart')}
        title={tr(uiLang, 'Phát lại từ đầu', 'Restart')}
      >
        <RotateCcw size={14} />
      </button>

      <input
        type="range"
        className="audio-seek"
        min={0}
        max={duration || 100}
        step={0.1}
        value={duration > 0 ? Math.min(currentTime, duration) : 0}
        onChange={(e) => {
          const val = Number(e.target.value);
          setCurrentTime(val);
          if (audioRef.current && duration > 0) audioRef.current.currentTime = val;
        }}
        aria-label={tr(uiLang, 'Thanh thời gian', 'Audio progress')}
      />

      <span className="muted" style={{ fontSize: 12, fontWeight: 700, minWidth: 74, textAlign: 'right' }}>
        {fmtTime(currentTime)} / {fmtTime(duration)}
      </span>

      <button
        type="button"
        className={`icon-only ${loop ? 'active' : 'ghost'}`}
        onClick={() => setLoop((l) => !l)}
        aria-label={tr(uiLang, 'Lặp lại', 'Loop')}
        title={tr(uiLang, 'Lặp lại', 'Loop')}
      >
        <Repeat size={13} />
      </button>

      <div style={{ position: 'relative' }}>
        <button
          type="button"
          className="sm"
          style={{ minWidth: 46, padding: '4px 8px' }}
          onClick={() => setSpeedMenuOpen((v) => !v)}
          aria-label={tr(uiLang, 'Tốc độ phát', 'Playback speed')}
        >
          {audioSpeed}x
        </button>
        {speedMenuOpen && (
          <div
            style={{
              position: 'absolute',
              right: 0,
              bottom: 'calc(100% + 6px)',
              background: '#ffffff',
              border: '1px solid var(--border)',
              borderRadius: 11,
              padding: 4,
              boxShadow: '0 10px 26px rgba(21, 34, 50, 0.16)',
              display: 'flex',
              gap: 3,
              zIndex: 60,
            }}
          >
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                className={`sm ${audioSpeed === sp ? 'primary' : 'ghost'}`}
                style={{ padding: '4px 9px' }}
                onClick={() => {
                  setAudioSpeed(sp);
                  setSpeedMenuOpen(false);
                }}
              >
                {sp}x
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
