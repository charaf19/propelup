import type { APIRoute } from 'astro';
import { query } from '../../../server/db';

export const GET: APIRoute = async ({ params }) => {
  const columns: Record<string, string> = { '520.webp': 'small', '960.webp': 'medium', '1200.webp': 'large' };
  const column = columns[params.size || ''];
  if (!column || !/^[a-f0-9-]{36}$/.test(params.id || '')) return new Response(null, { status: 404 });
  const [row] = await query<{ image: Uint8Array }>(`SELECT ${column} AS image FROM media WHERE id = ?`, [params.id!]);
  if (!row) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.image), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' } });
};
