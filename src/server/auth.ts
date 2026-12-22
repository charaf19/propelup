import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import type { APIContext } from 'astro';
import { query, execute } from './db';

const derive = promisify(scrypt);
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64) as Buffer;
  return `${salt}:${key.toString('hex')}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split(':');
  const actual = await derive(password, salt, 64) as Buffer;
  return timingSafeEqual(actual, Buffer.from(key, 'hex'));
}

let setup: Promise<void> | undefined;
export function bootstrap() {
  return setup ??= (async () => {
    if ((await query('SELECT id FROM admins LIMIT 1')).length) return;
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password || password.length < 14) return;
    const hashed = await hashPassword(password);
    // A second application instance may complete initialization first.
    try { await execute('INSERT INTO admins (id, email, password) VALUES (?, ?, ?)', [randomUUID(), email, hashed]); }
    catch (error) { if (!(await query('SELECT id FROM admins LIMIT 1')).length) throw error; }
  })();
}

export interface Session { id: string; admin_id: string; csrf: string; email: string; role: string; }
export async function getSession(context: Pick<APIContext, 'cookies'>) {
  const token = context.cookies.get('propelup_session')?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const [session] = await query<Session>('SELECT sessions.id, admin_id, csrf, email, role FROM sessions JOIN admins ON admins.id = sessions.admin_id WHERE sessions.id = ? AND expires > ? AND admins.active = 1', [digest(token), new Date().toISOString()]);
  return session ?? null;
}

export async function login(context: APIContext, adminId: string) {
  const token = randomBytes(32).toString('hex');
  await execute('DELETE FROM sessions WHERE expires < ?', [new Date().toISOString()]);
  await execute('INSERT INTO sessions (id, admin_id, csrf, expires) VALUES (?, ?, ?, ?)', [digest(token), adminId, randomBytes(32).toString('hex'), new Date(Date.now() + 8 * 3600000).toISOString()]);
  context.cookies.set('propelup_session', token, { httpOnly: true, secure: context.url.protocol === 'https:' || process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 8 * 3600 });
}

export function sameOrigin(context: APIContext) {
  const origin = context.request.headers.get('origin');
  return origin === new URL(process.env.SITE_URL || context.url.origin).origin;
}
