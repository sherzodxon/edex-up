'use client';

import { Gauge, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { uz } from '@edex/shared';
import { cx, DotsLoader } from './ui';

const t = uz.video;
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const fmt = (s: number) => {
  if (!Number.isFinite(s)) return '0:00';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/** Bosilgan joyni va sudrashni qo'llaydigan chiziq (vaqt va ovoz uchun). */
function Track({
  value,
  max,
  buffered,
  onChange,
  label,
  className,
}: {
  value: number;
  max: number;
  buffered?: number;
  onChange: (v: number) => void;
  label: string;
  className?: string;
}) {
  const pct = max ? (value / max) * 100 : 0;
  return (
    <div className={cx('group/track relative flex h-4 items-center', className)}>
      <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25 transition-[height] group-hover/track:h-1.5">
        {buffered !== undefined && <div className="absolute inset-y-0 left-0 bg-white/35" style={{ width: `${max ? (buffered / max) * 100 : 0}%` }} />}
        <div className="absolute inset-y-0 left-0 bg-brand-400" style={{ width: `${pct}%` }} />
      </div>
      <div
        className="pointer-events-none absolute size-3.5 -translate-x-1/2 rounded-full bg-white shadow ring-2 ring-brand-500 transition-transform group-hover/track:scale-110"
        style={{ left: `${pct}%` }}
      />
      <input
        type="range"
        min={0}
        max={max || 0}
        step="any"
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 w-full cursor-pointer opacity-0"
      />
    </div>
  );
}

function Ctl({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-lg text-white transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:outline-none"
    >
      {children}
    </button>
  );
}

/**
 * EdEx video pleyeri: brend ko'rinishi, 10 soniya o'tkazish, tezlik, to'liq ekran, klaviatura.
 * Yuklab olish va PiP yo'q; o'ng tugma menyusi o'chirilgan.
 */
export function VideoPlayer({ src, title, onPlay }: { src: string; title?: string; onPlay?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [showUi, setShowUi] = useState(true);
  const [error, setError] = useState(false);
  const [waiting, setWaiting] = useState(false);

  // HLS (Bunny Stream): Safari o'zi o'ynaydi, qolganlarida hls.js (faqat kerak bo'lganda yuklanadi)
  // Pleyer src olingach (klientda) chiziladi — document bor
  const viaJs = /\.m3u8(\?|$)/.test(src) && !document.createElement('video').canPlayType('application/vnd.apple.mpegurl');
  useEffect(() => {
    const el = video.current;
    if (!el || !viaJs) return;
    let player: { destroy(): void } | undefined;
    let cancelled = false;
    import('hls.js').then(({ default: Hls }) => {
      if (cancelled) return;
      if (!Hls.isSupported()) return setError(true);
      const h = new Hls();
      h.on(Hls.Events.ERROR, (_e, d) => d.fatal && setError(true));
      h.loadSource(src);
      h.attachMedia(el);
      player = h;
    });
    return () => {
      cancelled = true;
      player?.destroy();
    };
  }, [src, viaJs]);

  const v = () => video.current!;
  const toggle = useCallback(() => (v().paused ? v().play() : v().pause()), []);
  const skip = useCallback((d: number) => {
    v().currentTime = Math.min(Math.max(0, v().currentTime + d), v().duration || 0);
  }, []);
  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else box.current?.requestFullscreen();
  }, []);
  const toggleMute = useCallback(() => {
    v().muted = !v().muted;
  }, []);

  const poke = useCallback(() => {
    setShowUi(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => !video.current?.paused && setShowUi(false), 2500);
  }, []);

  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      clearTimeout(hideTimer.current);
    };
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase();
    const map: Record<string, () => void> = {
      ' ': toggle,
      k: toggle,
      arrowleft: () => skip(-10),
      arrowright: () => skip(10),
      f: toggleFull,
      m: toggleMute,
    };
    if (map[k]) {
      e.preventDefault();
      map[k]();
      poke();
    }
  };

  return (
    <div
      ref={box}
      tabIndex={0}
      role="region"
      aria-label={title ?? t.play}
      onKeyDown={onKey}
      onMouseMove={poke}
      onMouseLeave={() => playing && setShowUi(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={cx(
        'group relative overflow-hidden bg-ink outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
        full ? 'h-full w-full' : 'aspect-video w-full rounded-2xl',
        !showUi && playing && 'cursor-none',
      )}
    >
      <video
        ref={video}
        src={viaJs ? undefined : src}
        playsInline
        preload="metadata"
        disablePictureInPicture
        controlsList="nodownload noremoteplayback noplaybackrate"
        className="size-full"
        onClick={toggle}
        onDoubleClick={toggleFull}
        onPlay={() => {
          setPlaying(true);
          poke();
          onPlay?.();
        }}
        onPause={() => {
          setPlaying(false);
          setShowUi(true);
        }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onProgress={(e) => {
          const b = e.currentTarget.buffered;
          if (b.length) setBuffered(b.end(b.length - 1));
        }}
        onVolumeChange={(e) => {
          setVolume(e.currentTarget.volume);
          setMuted(e.currentTarget.muted);
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onError={() => setError(true)}
      />

      {error && <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/90">{t.error}</div>}

      {/* Markazdagi katta tugma */}
      {!error && (!playing || waiting) && (
        <button
          type="button"
          aria-label={t.play}
          onClick={toggle}
          className="absolute top-1/2 left-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-brand-600/90 text-white shadow-[0_10px_40px_-10px_rgba(51,117,0,0.9)] transition-transform hover:scale-105"
        >
          {waiting && playing ? (
            <DotsLoader className="size-7 scale-150" />
          ) : (
            <Play className="ml-1 size-7 fill-white" aria-hidden />
          )}
        </button>
      )}

      {/* Pastki panel */}
      <div
        className={cx(
          'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pt-10 pb-2 transition-opacity duration-300',
          showUi || !playing ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      >
        <Track value={time} max={duration} buffered={buffered} onChange={(x) => (v().currentTime = x)} label={t.seek} />
        <div className="mt-1 flex items-center gap-1">
          <Ctl label={playing ? t.pause : t.play} onClick={toggle}>
            {playing ? <Pause className="size-5 fill-white" aria-hidden /> : <Play className="size-5 fill-white" aria-hidden />}
          </Ctl>
          <Ctl label={t.back10} onClick={() => skip(-10)}>
            <RotateCcw className="size-5" aria-hidden />
          </Ctl>
          <Ctl label={t.forward10} onClick={() => skip(10)}>
            <RotateCw className="size-5" aria-hidden />
          </Ctl>
          <div className="group/vol flex items-center">
            <Ctl label={muted ? t.unmute : t.mute} onClick={toggleMute}>
              {muted || volume === 0 ? <VolumeX className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
            </Ctl>
            <Track
              value={muted ? 0 : volume}
              max={1}
              onChange={(x) => {
                v().volume = x;
                v().muted = x === 0;
              }}
              label={t.volume}
              className="w-0 opacity-0 transition-all group-hover/vol:w-20 group-hover/vol:opacity-100 focus-within:w-20 focus-within:opacity-100"
            />
          </div>
          <span className="ml-2 font-mono text-xs text-white/90 tabular-nums">
            {fmt(time)} / {fmt(duration)}
          </span>
          <div className="relative ml-auto">
            <button
              type="button"
              aria-label={t.speed}
              aria-expanded={speedOpen}
              onClick={() => setSpeedOpen(!speedOpen)}
              className="flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-white hover:bg-white/15"
            >
              <Gauge className="size-4" aria-hidden />
              {speed}x
            </button>
            {speedOpen && (
              <div role="menu" className="absolute right-0 bottom-11 min-w-24 overflow-hidden rounded-xl bg-ink/95 py-1 shadow-xl ring-1 ring-white/10">
                {SPEEDS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    role="menuitemradio"
                    aria-checked={speed === sp}
                    onClick={() => {
                      v().playbackRate = sp;
                      setSpeed(sp);
                      setSpeedOpen(false);
                    }}
                    className={cx('block w-full px-4 py-1.5 text-left text-sm text-white hover:bg-white/10', speed === sp && 'font-bold text-brand-300')}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            )}
          </div>
          <Ctl label={full ? t.exitFullscreen : t.fullscreen} onClick={toggleFull}>
            {full ? <Minimize className="size-5" aria-hidden /> : <Maximize className="size-5" aria-hidden />}
          </Ctl>
        </div>
      </div>
    </div>
  );
}
