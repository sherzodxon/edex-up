'use client';

import { Lock } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { uz } from '@edex/shared';
import { RoleShell } from '@/components/shell';
import { EmptyState } from '@/components/ui';
import { canOpen, pagesOf } from '@/lib/admin-pages';
import { useAuth } from '@/lib/auth';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const allowed = canOpen(user, usePathname());
  return (
    <RoleShell role="ADMIN" nav={pagesOf(user)}>
      {allowed ? children : <EmptyState icon={Lock} text={uz.staff.noAccess} hint={uz.staff.noAccessHint} />}
    </RoleShell>
  );
}
