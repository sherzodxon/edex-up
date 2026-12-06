import { PWA_ROLES, roleManifest, type PwaRole } from '@/lib/pwa';

export const dynamic = 'force-static';
export const generateStaticParams = () => PWA_ROLES.map((role) => ({ role }));

export async function GET(_req: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (!PWA_ROLES.includes(role as PwaRole)) return new Response(null, { status: 404 });
  return new Response(JSON.stringify(roleManifest(role as PwaRole)), { headers: { 'Content-Type': 'application/manifest+json' } });
}
