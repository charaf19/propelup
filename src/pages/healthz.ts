import type { APIRoute } from 'astro';
import { query } from '../server/db';

export const GET: APIRoute = async () => {
  try {
    const [row] = await query<{ ok: number }>('SELECT 1 AS ok');
    if (Number(row?.ok) !== 1) throw new Error('Database unavailable');
    return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch {
    return new Response(JSON.stringify({ ok: false }), { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
};
