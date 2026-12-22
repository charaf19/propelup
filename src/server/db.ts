import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import mysql from 'mysql2/promise';
import { migrations, type MigrationValue } from './migrations';

type Value = MigrationValue;
const remote = Boolean(process.env.DATABASE_URL);
const pool = remote ? mysql.createPool({ uri: process.env.DATABASE_URL!, connectionLimit: 5 }) : null;
let local: DatabaseSync;
let sqliteQueue = Promise.resolve();
async function serialize<T>(operation: () => T | Promise<T>) {
  const previous = sqliteQueue;
  let release!: () => void;
  sqliteQueue = new Promise<void>(resolve => { release = resolve; });
  await previous;
  try { return await operation(); } finally { release(); }
}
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
  await migrate();
})();

async function migrate() {
  const table = 'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name VARCHAR(100) NOT NULL, applied_at VARCHAR(30) NOT NULL)';
  if (pool) {
    const connection = await pool.getConnection();
    let locked = false;
    try {
      const [locks] = await connection.query<mysql.RowDataPacket[]>("SELECT GET_LOCK('propelup_schema_migrations', 30) AS acquired");
      if (locks[0].acquired !== 1) throw new Error('Could not acquire the database migration lock.');
      locked = true;
      await connection.query(table);
      const db = {
        dialect: 'mysql' as const,
        run: async (sql: string, values: Value[] = []) => { await connection.execute(sql, values); },
        rows: async <T>(sql: string, values: Value[] = []) => (await connection.execute(sql, values))[0] as T[],
      };
      const applied = new Set((await db.rows<{ version: number }>('SELECT version FROM schema_migrations')).map(row => Number(row.version)));
      for (const migration of migrations) {
        if (applied.has(migration.version)) continue;
        await migration.apply(db);
        await db.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [migration.version, migration.name, new Date().toISOString()]);
      }
    } finally {
      if (locked) await connection.query("SELECT RELEASE_LOCK('propelup_schema_migrations')");
      connection.release();
    }
    return;
  }
  local.exec('BEGIN IMMEDIATE');
  try {
    local.exec(table);
    const db = {
      dialect: 'sqlite' as const,
      run: async (sql: string, values: Value[] = []) => { local.prepare(sql).run(...values); },
      rows: async <T>(sql: string, values: Value[] = []) => local.prepare(sql).all(...values) as T[],
    };
    const applied = new Set((await db.rows<{ version: number }>('SELECT version FROM schema_migrations')).map(row => Number(row.version)));
    for (const migration of migrations) {
      if (applied.has(migration.version)) continue;
      await migration.apply(db);
      await db.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [migration.version, migration.name, new Date().toISOString()]);
    }
    local.exec('COMMIT');
  } catch (error) {
    local.exec('ROLLBACK');
    throw error;
  }
}

export async function query<T>(sql: string, values: Value[] = []): Promise<T[]> {
  await ready;
  return (pool ? await raw(sql, values) : await serialize(() => raw(sql, values))) as T[];
}

export async function execute(sql: string, values: Value[] = []): Promise<number> {
  await ready;
  return (await (pool ? raw(sql, values) : serialize(() => raw(sql, values))) as { affectedRows: number }).affectedRows;
}

export async function transaction<T>(work: (db: { rows<R>(sql: string, values?: Value[]): Promise<R[]>; run(sql: string, values?: Value[]): Promise<number> }) => Promise<T>): Promise<T> {
  await ready;
  if (pool) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const db = {
        rows: async <R>(sql: string, values: Value[] = []) => (await connection.execute(sql, values))[0] as R[],
        run: async (sql: string, values: Value[] = []) => Number(((await connection.execute(sql, values))[0] as mysql.ResultSetHeader).affectedRows),
      };
      const result = await work(db);
      await connection.commit();
      return result;
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
  }
  return serialize(async () => {
    local.exec('BEGIN IMMEDIATE');
    const db = {
      rows: async <R>(sql: string, values: Value[] = []) => local.prepare(sql).all(...values) as R[],
      run: async (sql: string, values: Value[] = []) => Number(local.prepare(sql).run(...values).changes),
    };
    try { const result = await work(db); local.exec('COMMIT'); return result; }
    catch (error) { local.exec('ROLLBACK'); throw error; }
  });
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
