import type { APIRoute } from 'astro';
import { execute, query, rateLimit } from '../../server/db';
import { digest, sameOrigin } from '../../server/auth';
import { readForm, field, FormError, json, failure } from '../../server/forms';
import { services } from '../../site';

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
    if (kind === 'quote' && (!selected.length || selected.some(item => ![...services.map(service => service.title), 'Autre demande'].includes(item)))) throw new FormError('Choisissez au moins un service.');
    const subject = field(data, 'sujet', 150, kind === 'contact');
    if ((await query('SELECT id FROM inquiries WHERE id = ?', [id])).length) return json({ ok: true });
    if (!await rateLimit(`inquiry-email:${digest(email)}`, 5, 60) || !await rateLimit(`inquiry-ip:${digest(context.clientAddress)}`, 30, 10)) throw new FormError('Trop de demandes. Réessayez plus tard.', 429);
    const now = new Date().toISOString();
    const values = [id, kind, name, email, field(data, 'organisation', 150), field(data, 'telephone', 50), subject, message, selected.join(' · '), field(data, 'budget', 100), field(data, 'echeance', 100), 'new', '', now, now];
    try { await execute('INSERT INTO inquiries (id, kind, name, email, organization, phone, subject, message, services, budget, timeline, status, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', values); }
    catch (error) { if (!(await query('SELECT id FROM inquiries WHERE id = ?', [id])).length) throw error; }
    if (!context.request.headers.get('accept')?.includes('application/json')) return context.redirect('/merci/', 303);
    return json({ ok: true });
  } catch (error) { return failure(error); }
};
