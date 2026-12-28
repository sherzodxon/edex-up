'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { FeedbackHost } from '@/components/feedback';
import { UploadHost } from '@/components/upload-host';
import { AuthProvider } from '@/lib/auth';
import '@/lib/install';

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
      <UploadHost />
      <FeedbackHost />
    </QueryClientProvider>
  );
}
