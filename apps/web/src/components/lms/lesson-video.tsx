'use client';

import { useEffect, useState } from 'react';
import { formatBytes, uz, type FileMeta, type VideoLink } from '@edex/shared';
import { api } from '@/lib/api';
import { Button, ErrorText, Spinner } from '../ui';
import { VideoPlayer } from '../video-player';
import { FileButton } from './file-button';
import { confirmDelete } from './use-lms';

const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;

/** Yuklab olish tugmasi yo'q, o'ng tugma menyusi o'chirilgan; havola (`endpoint` — `.../video-url`) qisqa muddatli. */
export function LessonVideo({ endpoint }: { endpoint: string }) {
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
      <VideoPlayer src={src} />
      <p className="mt-1.5 text-xs text-ink-muted">{uz.video.hint}</p>
    </>
  );
}

/** Video yuklash / almashtirish / o'chirish tugmalari. `endpoint` — `.../video` (POST, DELETE). */
export function VideoButtons({ video, endpoint, onDone }: { video: FileMeta | null; endpoint: string; onDone: () => unknown }) {
  return (
    <>
      <FileButton
        label={video ? uz.lms.replaceVideo : uz.lms.uploadVideo}
        accept="video/mp4,video/webm"
        endpoint={endpoint}
        maxBytes={MAX_VIDEO_BYTES}
        onDone={onDone}
      />
      {video && (
        <Button size="sm" variant="ghost" onClick={() => confirmDelete(endpoint, onDone, uz.lms.confirmRemoveVideo)}>
          {uz.lms.removeVideo}
        </Button>
      )}
    </>
  );
}

/** Kurs rejasi darsi uchun video bo'limi (admin va qo'shimcha darsda ustoz). */
export function VideoPanel({ video, endpoint, hint, onDone }: { video: FileMeta | null; endpoint: string; hint: string; onDone: () => unknown }) {
  return (
    <section className="mb-5 rounded-2xl bg-sand-50 p-4 ring-1 ring-sand-200">
      <h3 className="text-sm font-semibold text-ink-soft">{uz.plan.video}</h3>
      <p className="text-xs break-words text-ink-muted">{video ? `${video.originalName} · ${formatBytes(video.size)}` : hint}</p>
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <VideoButtons video={video} endpoint={endpoint} onDone={onDone} />
      </div>
    </section>
  );
}
