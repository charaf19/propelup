import type { APIRoute } from 'astro';
import { query, rateLimit, transaction } from '../../server/db';
import { randomUUID } from 'node:crypto';
import { digest, sameOrigin } from '../../server/auth';
import { readForm, field, FormError, json, failure } from '../../server/forms';
import { services as originalServices } from '../../site';
import { getServices } from '../../server/services';

export const POST: APIRoute = async context => {
  try {
    if (!sameOrigin(context)) throw new FormError('Origine du formulaire invalide.', 403);
    const data = await readForm(context.request);
    if (field(data, '_gotcha', 1000)) return json({ ok: true });
    const kind = field(data, 'kind', 20, true);
    const id = field(data, 'request_id', 36, true);
    if (!['contact', 'quote'].includes(kind) || !/^[a-f0-9-]{36}$/.test(id)) throw new FormError('Demande invalide.');
    const name = field(data, 'nom', 120, true);
    const email = field(data, 'email', 254, true).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new FormError('Vérifiez votre adresse e-mail.');
    const message = field(data, 'message', 5000, true);
    const selected = data.getAll('services').map(String).join(' · ').split(' · ').filter(Boolean);
    const currentServices = await getServices();
    const allowedServices = new Set([...currentServices.map(service => service.title), ...originalServices.map(service => service.title), 'Autre demande']);
    if (kind === 'quote' && (!selected.length || selected.some(item => !allowedServices.has(item)))) throw new FormError('Choisissez au moins un service.');
    const subject = field(data, 'sujet', 150, kind === 'contact');
    if ((await query('SELECT id FROM inquiries WHERE id = ?', [id])).length) return json({ ok: true });
    if (!await rateLimit(`inquiry-email:${digest(email)}`, 5, 60) || !await rateLimit(`inquiry-ip:${digest(context.clientAddress)}`, 30, 10)) throw new FormError('Trop de demandes. Réessayez plus tard.', 429);
    const now = new Date().toISOString();
    const company = field(data, 'organisation', 150);
    const phone = field(data, 'telephone', 50);
    const budget = field(data, 'budget', 100);
    const timeline = field(data, 'echeance', 100);
    const servicesText = selected.join(' · ');
    await transaction(async db => {
      if ((await db.rows('SELECT id FROM inquiries WHERE id = ?', [id])).length) return;
      const [existing] = await db.rows<{ id: string }>('SELECT id FROM leads WHERE email = ? AND name = ? AND company = ? LIMIT 1', [email, name, company]);
      const leadId = existing?.id || randomUUID();
      if (!existing) await db.run('INSERT INTO leads (id, name, email, company, phone, services, budget, description, deadline, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [leadId, name, email, company, phone, servicesText, budget, message, timeline, '', now, now]);
      await db.run('INSERT INTO inquiries (id, kind, name, email, organization, phone, subject, message, services, budget, timeline, status, notes, created_at, updated_at, lead_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, kind, name, email, company, phone, subject, message, servicesText, budget, timeline, 'new', '', now, now, leadId]);
      await db.run('INSERT INTO lead_activities (id, lead_id, actor_id, kind, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)', [randomUUID(), leadId, null, 'inquiry', kind === 'quote' ? 'Demande de devis reçue' : 'Message reçu', now]);
    });
    if (!context.request.headers.get('accept')?.includes('application/json')) return context.redirect('/merci/', 303);
    return json({ ok: true });
  } catch (error) { return failure(error); }
};
