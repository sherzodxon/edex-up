'use client';

import { useQueryClient } from '@tanstack/react-query';
import { KeyRound, PlugZap, RefreshCw, ScanFace } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { formatDateTimeTashkent, uz, type FaceDevice, type StudentRow } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import { EntityForm } from '@/components/entity-form';
import { PasswordModal } from '@/components/password-modal';
import { Badge, Button } from '@/components/ui';
import { api } from '@/lib/api';
import { fullName, useAll } from '@/lib/options';
import { confirmDialog, toast } from '@/components/feedback';

const t = uz.face;
const deviceSchema = z.object({
  name: z.string({ required_error: uz.errors.required }).trim().min(1, uz.errors.required),
  location: z.string().trim().nullish(),
  host: z
    .string()
    .trim()
    .regex(/^https?:\/\/[^\s/]+(:\d+)?\/?$/, uz.face.hostFormat)
    .nullish()
    .or(z.literal('')),
  isapiUser: z.string().trim().nullish(),
  isapiPassword: z.string().nullish(),
  isActive: z.boolean().optional(),
});

export default function FaceDevicesPage() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['/admin/face/devices'] });
  const students = useAll<StudentRow>('/admin/students');
  const [key, setKey] = useState<{ login: null; password: string } | null>(null);
  const [simulating, setSimulating] = useState<FaceDevice | null>(null);

  async function rotate(d: FaceDevice) {
    if (!(await confirmDialog({ message: t.confirmRotate, tone: 'danger', confirmLabel: t.rotateKey }))) return;
    try {
      const r = await api.post<{ deviceKey: string }>(`/admin/face/devices/${d.id}/rotate-key`);
      setKey({ login: null, password: r.deviceKey });
    } catch (e) {
      toast.error(e);
    }
  }

  async function test(d: FaceDevice) {
    try {
      const r = await api.post<{ model: string | null; firmware: string | null }>(`/admin/face/devices/${d.id}/test`);
      toast.success(t.testOk(r.model ?? '?', r.firmware ?? '?'));
    } catch (e) {
      toast.error(e);
    }
    refresh();
  }

  async function sync() {
    try {
      const r = await api.post<{ students: number }>('/admin/face/sync');
      toast.success(t.synced(r.students));
    } catch (e) {
      toast.error(e);
    }
  }

  return (
    <>
      <p className="mb-3 rounded-xl bg-brand-50 p-3 text-sm text-ink-soft">{t.ruleNote}</p>
      <CrudPage<FaceDevice>
        title={`${t.title}: ${t.devices}`}
        createLabel={t.newDevice}
        endpoint="/admin/face/devices"
        issuedTitle={t.keyTitle}
        issuedNotice={t.keyNotice}
        headerActions={
          <Button variant="secondary" onClick={sync}>
            <RefreshCw className="size-4" aria-hidden />
            {t.sync}
          </Button>
        }
        fields={[
          { name: 'name', label: t.name, placeholder: 'Kirish 1' },
          { name: 'location', label: t.location },
          { name: 'host', label: t.host, hint: t.hostHint, placeholder: 'http://203.0.113.10:8080' },
          { name: 'isapiUser', label: t.isapiUser, placeholder: 'admin' },
          { name: 'isapiPassword', label: t.isapiPassword, type: 'password', hint: t.isapiPasswordHint },
          { name: 'isActive', label: uz.fields.isActive, type: 'checkbox', editOnly: true },
        ]}
        createSchema={deviceSchema}
        updateSchema={deviceSchema.partial()}
        toForm={(d) => ({ name: d.name, location: d.location ?? '', host: d.host ?? '', isapiUser: d.isapiUser ?? '', isapiPassword: '', isActive: d.isActive })}
        rowActions={(d) => (
          <>
            {d.host && (
              <Button size="sm" variant="ghost" onClick={() => test(d)}>
                <PlugZap className="size-4" aria-hidden />
                {t.test}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setSimulating(d)}>
              <ScanFace className="size-4" aria-hidden />
              {t.simulate}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => rotate(d)}>
              <KeyRound className="size-4" aria-hidden />
              {t.rotateKey}
            </Button>
          </>
        )}
        columns={[
          { label: t.name, render: (d) => <span className="font-medium">{d.name}</span> },
          { label: t.location, render: (d) => d.location ?? uz.common.none },
          {
            label: t.model,
            render: (d) => (
              <span className="text-xs">
                {d.model ?? uz.common.none}
                {d.host && <span className="block text-sand-500">{d.host}</span>}
              </span>
            ),
          },
          { label: t.lastSeen, render: (d) => (d.lastSeenAt ? formatDateTimeTashkent(d.lastSeenAt) : t.never) },
          {
            label: uz.fields.status,
            render: (d) => <Badge tone={d.isActive ? 'green' : 'slate'}>{d.isActive ? uz.common.active : uz.common.inactive}</Badge>,
          },
        ]}
      />
      {key && <PasswordModal value={key} title={t.keyTitle} notice={t.keyNotice} onClose={() => setKey(null)} />}
      {simulating && (
        <EntityForm
          title={`${t.simulateTitle} · ${simulating.name}`}
          fields={[
            {
              name: 'studentId',
              label: uz.fields.student,
              type: 'select',
              options: (students.data ?? []).map((s) => ({ value: s.id, label: fullName(s) })),
            },
            { name: 'occurredAt', label: t.time, type: 'datetime-local', hint: uz.finance.nowHint },
          ]}
          initial={{}}
          schema={z.object({ studentId: z.string({ required_error: uz.errors.required }).min(1), occurredAt: z.string().optional() })}
          onSubmit={async (data) => {
            const r = await api.post<{ result: keyof typeof t.resultLabel; groups: string[] }>(
              `/admin/face/devices/${simulating.id}/simulate`,
              data,
            );
            toast.info(`${t.resultLabel[r.result]}${r.groups.length ? `: ${r.groups.join(', ')}` : ''}`);
            setSimulating(null);
          }}
          onClose={() => setSimulating(null)}
        />
      )}
    </>
  );
}
