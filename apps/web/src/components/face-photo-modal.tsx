'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateTimeTashkent, uz, type StudentFace } from '@edex/shared';
import { api } from '@/lib/api';
import { FileButton } from './lms/file-button';
import { Badge, Button, ErrorText, Modal, Spinner } from './ui';
import { confirmDialog, toast } from '@/components/feedback';

const t = uz.face;
const TONE = { PENDING: 'amber', SYNCED: 'green', FAILED: 'red' } as const;

/** Admin: o'quvchi yuz rasmi va terminallarga yuklanish holati. */
export function FacePhotoModal({ studentId, name, onClose }: { studentId: string; name: string; onClose: () => void }) {
  const qc = useQueryClient();
  const key = ['/admin/face/students', studentId];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<StudentFace>(`/admin/face/students/${studentId}`) });
  // Terminalga yuklash fonda — bir oz kutib qayta so'raymiz
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    setTimeout(() => qc.invalidateQueries({ queryKey: key }), 1500);
  };

  async function remove() {
    if (!(await confirmDialog({ title: uz.common.deleteTitle, message: t.confirmRemovePhoto, tone: 'danger', confirmLabel: uz.common.delete }))) return;
    await api.delete(`/admin/face/students/${studentId}/photo`).catch(toast.error);
    refresh();
  }

  return (
    <Modal title={`${t.photo}: ${name}`} onClose={onClose}>
      {q.isLoading && <Spinner />}
      <ErrorText>{q.error?.message}</ErrorText>
      {q.data && (
        <div className="space-y-4">
          <div className="grid place-items-center rounded-2xl bg-sand-100 p-4">
            {q.data.photoPath ? (
              <img src={`/api${q.data.photoPath}`} alt={t.photo} className="max-h-64 rounded-xl object-contain" />
            ) : (
              <p className="py-10 text-sm text-sand-500">{t.noPhoto}</p>
            )}
          </div>
          <p className="text-xs text-ink-muted">{t.photoHint}</p>
          <div className="flex flex-wrap gap-2">
            <FileButton
              label={q.data.photoPath ? t.replacePhoto : t.uploadPhoto}
              variant="primary"
              accept="image/jpeg,image/png"
              endpoint={`/admin/face/students/${studentId}/photo`}
              maxBytes={5 * 1024 * 1024}
              onDone={refresh}
            />
            {q.data.photoPath && (
              <Button size="sm" variant="danger" onClick={remove}>
                {t.removePhoto}
              </Button>
            )}
          </div>
          {q.data.enrollments.length > 0 && (
            <ul className="divide-y divide-sand-100 text-sm">
              {q.data.enrollments.map((e) => (
                <li key={e.device.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {e.device.name}
                    <span className="block text-xs text-ink-muted">{e.error ?? formatDateTimeTashkent(e.updatedAt)}</span>
                  </span>
                  <Badge tone={TONE[e.status]}>{t.enrollment[e.status]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
