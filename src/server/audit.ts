import { randomUUID } from 'node:crypto';
import { execute } from './db';

export async function audit(actorId: string, action: string, targetType: string, targetId: string, summary: string) {
  await execute('INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [randomUUID(), actorId, action, targetType, targetId, summary.slice(0, 500), new Date().toISOString()]);
}
