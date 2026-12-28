'use client';

import { useEffect, useRef, useState } from 'react';
import { formatBytes, uz, type FileMeta, type VideoLink } from '@edex/shared';
import { api } from '@/lib/api';
import { Button, ErrorText, Spinner } from '../ui';
import { VideoPlayer } from '../video-player';
import { FileButton } from './file-button';
import { confirmDelete } from './use-lms';

const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;

/** Yuklab olish tugmasi yo'q, o'ng tugma menyusi o'chirilgan; havola (`endpoint` — `.../video-url`) qisqa muddatli. */
export function LessonVideo({ endpoint, onFirstPlay }: { endpoint: string; onFirstPlay?: () => void }) {
  const played = useRef(false);
  const [src, setSrc] = useState<string>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    api
      .get<VideoLink>(endpoint)
      .then((r) => setSrc(r.url ?? `/api${r.path}`))
      .catch((e) => setError(e.message));
  }, [endpoint]);

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!src) return <Spinner />;
  return (
    <>
      <VideoPlayer
        src={src}
        onPlay={() => {
          if (played.current) return;
          played.current = true;
          onFirstPlay?.();
        }}
      />
      <p className="mt-1.5 text-xs text-ink-muted">{uz.video.hint}</p>
    </>
  );
}

/** Video yuklash / almashtirish / o'chirish tugmalari. `endpoint` — `.../video` (POST, DELETE). */
function VideoButtons({ video, endpoint, onDone }: { video: FileMeta | null; endpoint: string; onDone: () => unknown }) {
  return (
    <>
      <FileButton
        label={video ? uz.lms.replaceVideo : uz.lms.uploadVideo}
        accept="video/mp4,video/webm"
        endpoint={endpoint}
        maxBytes={MAX_VIDEO_BYTES}
        onDone={onDone}
        background
      />
      {video && (
        <Button size="sm" variant="ghost" onClick={() => confirmDelete(endpoint, onDone, uz.lms.confirmRemoveVideo)}>
          {uz.lms.removeVideo}
        </Button>
      )}
    </>
  );
}

/** O'tilgan darsning videosi: ustoz darsdan keyin yuklaydi. `children` — «Ko'rdi n/t». */
export function VideoPanel({ video, endpoint, onDone, children }: { video: FileMeta | null; endpoint: string; onDone: () => unknown; children?: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-sand-50 p-4 ring-1 ring-sand-200">
      <h3 className="text-sm font-semibold text-ink-soft">{uz.plan.video}</h3>
      <p className="text-xs break-words text-ink-muted">{video ? `${video.originalName} · ${formatBytes(video.size)}` : uz.plan.videoHint}</p>
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <VideoButtons video={video} endpoint={endpoint} onDone={onDone} />
        {children}
      </div>
    </section>
  );
}
