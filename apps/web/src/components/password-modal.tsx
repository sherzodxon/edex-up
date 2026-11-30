'use client';

import { useState } from 'react';
import { uz } from '@edex/shared';
import { Button, Modal } from './ui';

export type IssuedPassword = { login: string | null; password: string };

export function PasswordModal({
  value,
  onClose,
  title = uz.admin.passwordTitle,
  notice = uz.admin.passwordNotice,
}: {
  value: IssuedPassword;
  onClose: () => void;
  title?: string;
  notice?: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(value.login ? `${value.login}\n${value.password}` : value.password);
    setCopied(true);
  };

  return (
    <Modal title={title} onClose={onClose}>
      <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{notice}</p>
      {value.login && (
        <div className="mb-2 text-sm">
          <span className="text-sand-500">{uz.admin.loginLabel}: </span>
          <span className="font-mono font-medium">{value.login}</span>
        </div>
      )}
      <div className="mb-4 rounded-2xl bg-sand-100 p-5 text-center font-mono text-lg tracking-wide break-all select-all sm:text-2xl">
        {value.password}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          {uz.common.close}
        </Button>
        <Button onClick={copy}>{copied ? uz.common.copied : uz.common.copy}</Button>
      </div>
    </Modal>
  );
}
