import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import mysql from 'mysql2/promise';

type Value = string | number | Buffer | null;
const remote = Boolean(process.env.DATABASE_URL);
const pool = remote ? mysql.createPool({ uri: process.env.DATABASE_URL!, connectionLimit: 5 }) : null;
let local: DatabaseSync;
if (!remote) {
  if (process.env.NODE_ENV === 'production' && !process.env.DATA_DIR) {
    throw new Error('Configure DATABASE_URL (Hostinger MySQL) or a persistent DATA_DIR before starting production.');
  }
  const file = resolve(process.env.DATA_DIR || './data', 'propelup.sqlite');
  mkdirSync(dirname(file), { recursive: true });
  local = new DatabaseSync(file);
  local.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
}

async function raw(sql: string, values: Value[] = []) {
  if (pool) {
    const [result] = await pool.execute(sql, values);
    return result;
  }
  const statement = local.prepare(sql);
  if (/^\s*SELECT/i.test(sql)) return statement.all(...values);
  return { affectedRows: Number(statement.run(...values).changes) };
}

const ready = (async () => {
  for (const sql of [
    'CREATE TABLE IF NOT EXISTS admins (id VARCHAR(36) PRIMARY KEY, email VARCHAR(254) UNIQUE NOT NULL, password VARCHAR(255) NOT NULL)',
    'CREATE TABLE IF NOT EXISTS sessions (id VARCHAR(64) PRIMARY KEY, admin_id VARCHAR(36) NOT NULL, csrf VARCHAR(64) NOT NULL, expires VARCHAR(30) NOT NULL)',
    'CREATE TABLE IF NOT EXISTS media (id VARCHAR(36) PRIMARY KEY, name VARCHAR(180) NOT NULL, alt VARCHAR(300) NOT NULL, small LONGBLOB NOT NULL, medium LONGBLOB NOT NULL, large LONGBLOB NOT NULL, created_at VARCHAR(30) NOT NULL)',
    'CREATE TABLE IF NOT EXISTS image_slots (slot VARCHAR(60) PRIMARY KEY, media_id VARCHAR(36) NOT NULL)',
    'CREATE TABLE IF NOT EXISTS posts (id VARCHAR(36) PRIMARY KEY, slug VARCHAR(150) UNIQUE NOT NULL, title VARCHAR(180) NOT NULL, excerpt VARCHAR(500) NOT NULL, body MEDIUMTEXT NOT NULL, cover_id VARCHAR(36), status VARCHAR(20) NOT NULL, created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL, published_at VARCHAR(30))',
    'CREATE TABLE IF NOT EXISTS inquiries (id VARCHAR(36) PRIMARY KEY, kind VARCHAR(20) NOT NULL, name VARCHAR(120) NOT NULL, email VARCHAR(254) NOT NULL, organization VARCHAR(150) NOT NULL, phone VARCHAR(50) NOT NULL, subject VARCHAR(150) NOT NULL, message TEXT NOT NULL, services TEXT NOT NULL, budget VARCHAR(100) NOT NULL, timeline VARCHAR(100) NOT NULL, status VARCHAR(20) NOT NULL, notes TEXT NOT NULL, created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL)',
    'CREATE TABLE IF NOT EXISTS rate_limits (id VARCHAR(160) PRIMARY KEY, hits INTEGER NOT NULL, expires VARCHAR(30) NOT NULL)',
  ]) await raw(sql);
})();

export async function query<T>(sql: string, values: Value[] = []): Promise<T[]> {
  await ready;
  return await raw(sql, values) as T[];
}

export async function execute(sql: string, values: Value[] = []): Promise<number> {
  await ready;
  return (await raw(sql, values) as { affectedRows: number }).affectedRows;
}

export async function rateLimit(key: string, maximum: number, minutes: number) {
  const now = new Date();
  const window = Math.floor(now.getTime() / (minutes * 60000));
  const id = `${key}:${window}`;
  const expires = new Date((window + 1) * minutes * 60000).toISOString();
  await execute('DELETE FROM rate_limits WHERE expires < ?', [now.toISOString()]);
  const suffix = remote ? 'ON DUPLICATE KEY UPDATE hits = hits + 1' : 'ON CONFLICT(id) DO UPDATE SET hits = hits + 1';
  await execute(`INSERT INTO rate_limits (id, hits, expires) VALUES (?, 1, ?) ${suffix}`, [id, expires]);
  const [row] = await query<{ hits: number }>('SELECT hits FROM rate_limits WHERE id = ?', [id]);
  return row.hits <= maximum;
}
