import type { APIRoute } from 'astro';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { execute, query, transaction } from '../../server/db';
import { sameOrigin, verifyPassword, hashPassword } from '../../server/auth';
import { readForm, field, json, failure, FormError } from '../../server/forms';
import { imageSlots, statusLabels, type Post } from '../../server/content';
import { can, actionPermission } from '../../server/permissions';
import { audit } from '../../server/audit';
import { services as originalServices } from '../../site';
import { filters, type Project } from '../../portfolio';
import { stages } from '../../server/leads';
import { roles, type Role } from '../../server/permissions';
import { priorities, projectStatuses, taskStatuses, projectTemplates } from '../../server/agency';
import { calculateQuote } from '../../server/finance';

function moneyMinor(value: string) {
  if (!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(value || '0')) throw new FormError('Montant invalide.');
  const [dirhams, cents = ''] = (value || '0').replace(',', '.').split('.');
  return Number(BigInt(dirhams) * 100n + BigInt(cents.padEnd(2, '0')));
}
function dateField(value: string) {
  if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) throw new FormError('Date invalide.');
  return value || null;
}

export const POST: APIRoute = async context => {
  try {
    const admin = context.locals.admin;
    if (!admin || !sameOrigin(context)) throw new FormError('Session invalide. Reconnectez-vous.', 403);
    const data = await readForm(context.request, 8 * 1024 * 1024 + 64000);
    if (field(data, 'csrf', 64) !== admin.csrf) throw new FormError('Session invalide. Rechargez la page.', 403);
    const intent = field(data, 'intent', 30, true);
    const permission = actionPermission(intent);
    if (permission && !can(admin.role, permission)) throw new FormError('Vous n’avez pas accès à cette action.', 403);
    if (intent === 'post' && field(data, 'status', 20) === 'published' && !can(admin.role, 'posts.publish')) throw new FormError('La publication nécessite une autorisation.', 403);
    let redirect = '/admin/';
    switch (intent) {
      case 'logout':
        await execute('DELETE FROM sessions WHERE id = ?', [admin.id]);
        context.cookies.delete('propelup_session', { path: '/' });
        redirect = '/admin/login/';
        break;
      case 'password': {
        const [record] = await query<{ password: string }>('SELECT password FROM admins WHERE id = ?', [admin.admin_id]);
        const password = field(data, 'password', 200, true);
        if (password.length < 14) throw new FormError('Utilisez au moins 14 caractères.');
        if (!await verifyPassword(field(data, 'current_password', 200, true), record.password)) throw new FormError('Le mot de passe actuel est incorrect.');
        await execute('UPDATE admins SET password = ? WHERE id = ?', [await hashPassword(password), admin.admin_id]);
        await execute('DELETE FROM sessions WHERE admin_id = ?', [admin.admin_id]);
        context.cookies.delete('propelup_session', { path: '/' });
        redirect = '/admin/login/?changed=1';
        break;
      }
      case 'upload': {
        const file = data.get('image');
        if (!(file instanceof File) || !file.size || file.size > 8 * 1024 * 1024) throw new FormError('Choisissez une image de 8 Mo maximum.');
        const buffer = Buffer.from(await file.arrayBuffer());
        let images: Buffer[];
        try {
          const metadata = await sharp(buffer, { limitInputPixels: 24000000 }).metadata();
          if (!['jpeg', 'png', 'webp'].includes(metadata.format || '') || (metadata.pages || 1) > 1) throw new Error();
          images = await Promise.all([520, 960, 1200].map(width => sharp(buffer, { limitInputPixels: 24000000 }).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()));
        } catch { throw new FormError('Utilisez une image JPEG, PNG ou WebP valide, de 24 mégapixels maximum.'); }
        await execute('INSERT INTO media (id, name, alt, small, medium, large, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [randomUUID(), file.name.slice(0, 180), field(data, 'alt', 300, true), ...images, new Date().toISOString()]);
        redirect = '/admin/images/?saved=1';
        break;
      }
      case 'media-alt':
        await execute('UPDATE media SET alt = ? WHERE id = ?', [field(data, 'alt', 300, true), field(data, 'id', 36, true)]);
        redirect = '/admin/images/?saved=1';
        break;
      case 'image-slot': {
        const slot = field(data, 'slot', 60, true);
        const mediaId = field(data, 'media_id', 36);
        if (!(slot in imageSlots)) throw new FormError('Emplacement invalide.');
        if (mediaId) {
          if (!(await query('SELECT id FROM media WHERE id = ?', [mediaId])).length) throw new FormError('Image introuvable.');
          await execute('REPLACE INTO image_slots (slot, media_id) VALUES (?, ?)', [slot, mediaId]);
        } else await execute('DELETE FROM image_slots WHERE slot = ?', [slot]);
        redirect = '/admin/images/?saved=1';
        break;
      }
      case 'post': {
        const id = field(data, 'id', 36) || randomUUID();
        const title = field(data, 'title', 180, true);
        const slug = field(data, 'slug', 150, true);
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new FormError('L’adresse utilise des lettres minuscules, chiffres et tirets.');
        const status = field(data, 'status', 20, true);
        if (!['draft', 'published'].includes(status)) throw new FormError('Statut invalide.');
        const excerpt = field(data, 'excerpt', 500, true);
        const body = field(data, 'body', 50000, true);
        const cover = field(data, 'cover_id', 36) || null;
        if (cover && !(await query('SELECT id FROM media WHERE id = ?', [cover])).length) throw new FormError('Image introuvable.');
        if (status === 'published' && !cover) throw new FormError('Choisissez une couverture avant de publier.');
        if ((await query('SELECT id FROM posts WHERE slug = ? AND id <> ?', [slug, id])).length) throw new FormError('Cette adresse est déjà utilisée par un article.');
        const [existing] = await query<Post>('SELECT * FROM posts WHERE id = ?', [id]);
        const now = new Date().toISOString();
        const published = existing?.published_at || (status === 'published' ? now : null);
        if (existing) {
          if (existing.published_at && existing.slug !== slug) throw new FormError('L’adresse d’un article déjà publié doit être conservée.');
          const changed = await execute('UPDATE posts SET title = ?, slug = ?, excerpt = ?, body = ?, cover_id = ?, status = ?, published_at = ?, updated_at = ? WHERE id = ? AND updated_at = ?', [title, slug, excerpt, body, cover, status, published, now, id, field(data, 'version', 30, true)]);
          if (!changed) throw new FormError('Cet article a changé dans une autre fenêtre. Copiez votre texte puis rechargez avant de réessayer.', 409);
        } else await execute('INSERT INTO posts (id, title, slug, excerpt, body, cover_id, status, published_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, title, slug, excerpt, body, cover, status, published, now, now]);
        redirect = `/admin/articles/${id}/?saved=1`;
        await audit(admin.admin_id, existing ? 'post.updated' : 'post.created', 'post', id, `Statut ${status}`);
        break;
      }
      case 'service': {
        const id = field(data, 'id', 60, true);
        const [existing] = await query<{ updated_at: string }>('SELECT updated_at FROM services WHERE id = ?', [id]);
        if (!existing) throw new FormError('Expertise introuvable.', 404);
        const icon = field(data, 'icon', 40, true);
        if (!originalServices.some(service => service.icon === icon)) throw new FormError('Icône invalide.');
        const image = field(data, 'image', 60, true);
        if (!(image in imageSlots)) throw new FormError('Image invalide.');
        const lines = field(data, 'deliverables', 3000, true).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        if (!lines.length || lines.length > 12 || lines.some(line => line.length > 150)) throw new FormError('Saisissez entre 1 et 12 livrables de 150 caractères maximum.');
        const order = Number(field(data, 'display_order', 4, true));
        if (!Number.isInteger(order) || order < 0 || order > 999) throw new FormError('Ordre invalide.');
        const changed = await execute('UPDATE services SET title = ?, description = ?, detail = ?, icon = ?, image = ?, alt = ?, deliverables = ?, featured = ?, active = ?, display_order = ?, seo_title = ?, seo_description = ?, updated_at = ? WHERE id = ? AND updated_at = ?', [
          field(data, 'title', 180, true), field(data, 'description', 1000, true), field(data, 'detail', 10000, true), icon, image,
          field(data, 'alt', 300, true), JSON.stringify(lines), field(data, 'featured', 1) === '1' ? 1 : 0, field(data, 'active', 1) === '1' ? 1 : 0,
          order, field(data, 'seo_title', 180), field(data, 'seo_description', 500), new Date().toISOString(), id, field(data, 'version', 30, true),
        ]);
        if (!changed) throw new FormError('Cette expertise a été modifiée dans une autre fenêtre. Rechargez la page.', 409);
        await audit(admin.admin_id, 'service.updated', 'service', id, 'Contenu, visibilité ou classement modifié');
        redirect = `/admin/expertises/${id}/?saved=1`;
        break;
      }
      case 'portfolio': {
        const slug = field(data, 'slug', 150, true);
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new FormError('Adresse invalide. Utilisez des lettres minuscules, chiffres et tirets.');
        const status = field(data, 'status', 20, true);
        if (!['draft', 'published', 'archived'].includes(status)) throw new FormError('Statut invalide.');
        const category = field(data, 'category', 30, true);
        if (!filters.some(item => item.id === category && item.id !== 'all')) throw new FormError('Catégorie invalide.');
        const client = field(data, 'client', 180);
        const approved = field(data, 'client_approved', 1) === '1';
        if (status === 'published' && client && !approved) throw new FormError('L’accord de publication du client est requis avant la mise en ligne.');
        const order = Number(field(data, 'display_order', 4, true));
        if (!Number.isInteger(order) || order < 0 || order > 999) throw new FormError('Ordre invalide.');
        const image = field(data, 'image', 100, true);
        const galleryImages = [1, 2].map(index => ({ image: field(data, `gallery_image_${index}`, 100), alt: field(data, `gallery_alt_${index}`, 300) })).filter(item => item.image);
        async function validImage(value: string) {
          if (value.startsWith('media:')) return (await query('SELECT id FROM media WHERE id = ?', [value.slice(6)])).length > 0;
          return value in imageSlots;
        }
        if (!await validImage(image) || (await Promise.all(galleryImages.map(item => validImage(item.image)))).some(valid => !valid)) throw new FormError('Image introuvable.');
        if (galleryImages.some(item => !item.alt)) throw new FormError('Décrivez chaque image de la galerie.');
        const deliverables = field(data, 'deliverables', 3000, true).split(/\r?\n/).map(item => item.trim()).filter(Boolean);
        if (!deliverables.length || deliverables.length > 12 || deliverables.some(item => item.length > 150)) throw new FormError('Vérifiez les livrables.');
        const project: Project = {
          slug, title: field(data, 'title', 180, true), category: category as Project['category'],
          disciplines: field(data, 'disciplines', 300, true), summary: field(data, 'summary', 1000, true),
          brief: field(data, 'brief', 5000, true), direction: field(data, 'direction', 5000, true), execution: field(data, 'execution', 5000, true),
          image, alt: field(data, 'alt', 300, true), deliverables,
          gallery: galleryImages,
          ...(client ? { client } : {}),
        };
        const [existing] = await query<{ updated_at: string }>('SELECT updated_at FROM portfolio_projects WHERE slug = ?', [slug]);
        const now = new Date().toISOString();
        const values = [JSON.stringify(project), status, order, approved ? 1 : 0, field(data, 'featured', 1) === '1' ? 1 : 0, field(data, 'seo_title', 180), field(data, 'seo_description', 500), now];
        if (existing) {
          const changed = await execute('UPDATE portfolio_projects SET data_json = ?, status = ?, display_order = ?, client_approved = ?, featured = ?, seo_title = ?, seo_description = ?, updated_at = ? WHERE slug = ? AND updated_at = ?', [...values, slug, field(data, 'version', 30, true)]);
          if (!changed) throw new FormError('Cette réalisation a été modifiée dans une autre fenêtre. Rechargez la page.', 409);
        } else {
          try { await execute('INSERT INTO portfolio_projects (slug, data_json, status, display_order, client_approved, featured, seo_title, seo_description, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [slug, ...values]); }
          catch (error) { if ((await query('SELECT slug FROM portfolio_projects WHERE slug = ?', [slug])).length) throw new FormError('Cette adresse est déjà utilisée.', 409); throw error; }
        }
        await audit(admin.admin_id, existing ? 'portfolio.updated' : 'portfolio.created', 'portfolio', slug, `Statut ${status}`);
        redirect = `/admin/realisations/${slug}/?saved=1`;
        break;
      }
      case 'inquiry': {
        const id = field(data, 'id', 36, true);
        const status = field(data, 'status', 20, true);
        if (!(status in statusLabels)) throw new FormError('Statut invalide.');
        const changed = await execute('UPDATE inquiries SET status = ?, notes = ?, updated_at = ? WHERE id = ? AND updated_at = ?', [status, field(data, 'notes', 10000), new Date().toISOString(), id, field(data, 'version', 30, true)]);
        if (!changed) throw new FormError('Cette demande a été modifiée. Rechargez la page avant de réessayer.', 409);
        await audit(admin.admin_id, 'inquiry.updated', 'inquiry', id, `Statut ${status}`);
        redirect = `/admin/demandes/${id}/?saved=1`;
        break;
      }
      case 'lead-create': {
        const name = field(data, 'name', 120, true);
        const email = field(data, 'email', 254, true).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new FormError('Adresse e-mail invalide.');
        const company = field(data, 'company', 150);
        const [duplicate] = await query<{ id: string }>('SELECT id FROM leads WHERE email = ? AND name = ? AND company = ? LIMIT 1', [email, name, company]);
        if (duplicate) throw new FormError('Un prospect avec ce nom, cette adresse et cette organisation existe déjà.', 409);
        const id = randomUUID();
        const now = new Date().toISOString();
        await execute('INSERT INTO leads (id, name, email, company, phone, website, services, budget, description, deadline, source, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, name, email, company, field(data, 'phone', 50), field(data, 'website', 300), field(data, 'services', 3000), field(data, 'budget', 100), field(data, 'description', 5000), field(data, 'deadline', 100), 'manuel', '', now, now]);
        await audit(admin.admin_id, 'lead.created', 'lead', id, 'Prospect créé');
        redirect = `/admin/prospects/${id}/?saved=1`;
        break;
      }
      case 'lead': {
        const id = field(data, 'id', 36, true);
        const stage = field(data, 'stage', 30, true);
        if (!(stage in stages)) throw new FormError('Étape invalide.');
        const priority = field(data, 'priority', 20, true);
        if (!['normal', 'high', 'urgent'].includes(priority)) throw new FormError('Priorité invalide.');
        const value = field(data, 'value_mad', 15) || '0';
        if (!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(value)) throw new FormError('Valeur estimée invalide.');
        const [dirhams, cents = ''] = value.replace(',', '.').split('.');
        const minor = BigInt(dirhams) * 100n + BigInt(cents.padEnd(2, '0'));
        const followUp = field(data, 'follow_up_at', 30);
        if (followUp && !/^\d{4}-\d{2}-\d{2}$/.test(followUp)) throw new FormError('Date de suivi invalide.');
        const lostReason = field(data, 'lost_reason', 500);
        if (stage === 'lost' && !lostReason) throw new FormError('Indiquez la raison de la perte.');
        const [previous] = await query<{ stage: string; updated_at: string }>('SELECT stage, updated_at FROM leads WHERE id = ?', [id]);
        if (!previous) throw new FormError('Prospect introuvable.', 404);
        const now = new Date().toISOString();
        const changed = await execute('UPDATE leads SET stage = ?, priority = ?, value_minor = ?, follow_up_at = ?, notes = ?, lost_reason = ?, updated_at = ? WHERE id = ? AND updated_at = ?', [stage, priority, Number(minor), followUp || null, field(data, 'notes', 10000), lostReason, now, id, field(data, 'version', 30, true)]);
        if (!changed) throw new FormError('Ce prospect a été modifié dans une autre fenêtre. Rechargez la page.', 409);
        if (previous.stage !== stage) await execute('INSERT INTO lead_activities (id, lead_id, actor_id, kind, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)', [randomUUID(), id, admin.admin_id, 'stage', `${stages[previous.stage as keyof typeof stages] || previous.stage} → ${stages[stage as keyof typeof stages]}`, now]);
        await audit(admin.admin_id, 'lead.updated', 'lead', id, `Étape ${stage}`);
        redirect = `/admin/prospects/${id}/?saved=1`;
        break;
      }
      case 'lead-convert': {
        const leadId = field(data, 'id', 36, true);
        const created = await transaction(async db => {
          const [lead] = await db.rows<{ id: string; name: string; email: string; company: string; phone: string; website: string; services: string; notes: string; client_id: string | null }>('SELECT id, name, email, company, phone, website, services, notes, client_id FROM leads WHERE id = ?', [leadId]);
          if (!lead) throw new FormError('Prospect introuvable.', 404);
          if (lead.client_id) return lead.client_id;
          if (!lead.company) throw new FormError('Renseignez une organisation avant de convertir ce prospect.');
          const clientId = randomUUID();
          const now = new Date().toISOString();
          const changed = await db.run("UPDATE leads SET client_id = ?, stage = 'won', updated_at = ? WHERE id = ? AND client_id IS NULL", [clientId, now, leadId]);
          if (!changed) return (await db.rows<{ client_id: string }>('SELECT client_id FROM leads WHERE id = ?', [leadId]))[0].client_id;
          await db.run('INSERT INTO clients (id, company, contact_name, email, phone, website, services, account_manager_id, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [clientId, lead.company, lead.name, lead.email, lead.phone, lead.website, lead.services, admin.admin_id, lead.notes, now, now]);
          await db.run('INSERT INTO lead_activities (id, lead_id, actor_id, kind, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)', [randomUUID(), leadId, admin.admin_id, 'conversion', `Converti en client ${clientId}`, now]);
          return clientId;
        });
        await audit(admin.admin_id, 'lead.converted', 'client', created, `Prospect ${leadId} converti`);
        redirect = `/admin/clients/${created}/?saved=1`;
        break;
      }
      case 'client-create': {
        const company = field(data, 'company', 150, true);
        const contact = field(data, 'contact_name', 120, true);
        const email = field(data, 'email', 254, true).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new FormError('Adresse e-mail invalide.');
        const id = randomUUID();
        const now = new Date().toISOString();
        await execute('INSERT INTO clients (id, company, contact_name, email, phone, services, account_manager_id, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, company, contact, email, field(data, 'phone', 50), field(data, 'services', 3000), admin.admin_id, field(data, 'notes', 10000), now, now]);
        await audit(admin.admin_id, 'client.created', 'client', id, company);
        redirect = `/admin/clients/${id}/?saved=1`;
        break;
      }
      case 'client': {
        const id = field(data, 'id', 36, true);
        const email = field(data, 'email', 254, true).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new FormError('Adresse e-mail invalide.');
        const status = field(data, 'status', 20, true);
        if (!['active', 'inactive'].includes(status)) throw new FormError('Statut invalide.');
        const changed = await execute('UPDATE clients SET company = ?, contact_name = ?, email = ?, phone = ?, address = ?, ice = ?, rc = ?, website = ?, services = ?, status = ?, notes = ?, updated_at = ? WHERE id = ? AND updated_at = ?', [field(data, 'company', 150, true), field(data, 'contact_name', 120, true), email, field(data, 'phone', 50), field(data, 'address', 500), field(data, 'ice', 30), field(data, 'rc', 30), field(data, 'website', 300), field(data, 'services', 3000), status, field(data, 'notes', 10000), new Date().toISOString(), id, field(data, 'version', 30, true)]);
        if (!changed) throw new FormError('Ce client a été modifié dans une autre fenêtre. Rechargez la page.', 409);
        await audit(admin.admin_id, 'client.updated', 'client', id, `Statut ${status}`);
        redirect = `/admin/clients/${id}/?saved=1`;
        break;
      }
      case 'project-create': {
        const clientId = field(data, 'client_id', 36, true);
        if (!(await query('SELECT id FROM clients WHERE id = ?', [clientId])).length) throw new FormError('Client introuvable.');
        const serviceId = field(data, 'service_id', 60);
        if (serviceId && !(await query('SELECT id FROM services WHERE id = ? AND active = 1', [serviceId])).length) throw new FormError('Expertise introuvable.');
        const managerId = field(data, 'manager_id', 36) || null;
        if (managerId && !(await query('SELECT id FROM admins WHERE id = ? AND active = 1', [managerId])).length) throw new FormError('Responsable introuvable.');
        const title = field(data, 'title', 180, true);
        const description = field(data, 'description', 10000);
        const start = dateField(field(data, 'start_date', 10));
        const deadline = dateField(field(data, 'deadline', 10));
        if (start && deadline && deadline < start) throw new FormError('L’échéance doit suivre la date de début.');
        const id = randomUUID();
        const now = new Date().toISOString();
        const withTemplate = field(data, 'template', 1) === '1';
        await transaction(async db => {
          await db.run('INSERT INTO agency_projects (id, client_id, service_id, title, description, manager_id, start_date, deadline, value_minor, priority, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, clientId, serviceId || null, title, description, managerId, start, deadline, moneyMinor(field(data, 'value_mad', 15)), 'normal', '', now, now]);
          if (withTemplate && serviceId) for (const task of projectTemplates[serviceId] || []) await db.run('INSERT INTO agency_tasks (id, project_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', [randomUUID(), id, task, '', now, now]);
        });
        await audit(admin.admin_id, 'project.created', 'project', id, title);
        redirect = `/admin/projets/${id}/?saved=1`;
        break;
      }
      case 'project': {
        const id = field(data, 'id', 36, true);
        const status = field(data, 'status', 30, true);
        const priority = field(data, 'priority', 20, true);
        if (!(status in projectStatuses) || !(priority in priorities)) throw new FormError('Statut ou priorité invalide.');
        const progress = Number(field(data, 'progress', 3, true));
        if (!Number.isInteger(progress) || progress < 0 || progress > 100) throw new FormError('Progression invalide.');
        const managerId = field(data, 'manager_id', 36) || null;
        if (managerId && !(await query('SELECT id FROM admins WHERE id = ? AND active = 1', [managerId])).length) throw new FormError('Responsable introuvable.');
        const start = dateField(field(data, 'start_date', 10));
        const deadline = dateField(field(data, 'deadline', 10));
        if (start && deadline && deadline < start) throw new FormError('L’échéance doit suivre la date de début.');
        const changed = await execute('UPDATE agency_projects SET title = ?, description = ?, manager_id = ?, start_date = ?, deadline = ?, value_minor = ?, progress = ?, priority = ?, status = ?, notes = ?, updated_at = ? WHERE id = ? AND updated_at = ?', [field(data, 'title', 180, true), field(data, 'description', 10000), managerId, start, deadline, moneyMinor(field(data, 'value_mad', 15)), progress, priority, status, field(data, 'notes', 10000), new Date().toISOString(), id, field(data, 'version', 30, true)]);
        if (!changed) throw new FormError('Ce projet a été modifié dans une autre fenêtre. Rechargez la page.', 409);
        await audit(admin.admin_id, 'project.updated', 'project', id, `Statut ${status} · ${progress} %`);
        redirect = `/admin/projets/${id}/?saved=1`;
        break;
      }
      case 'task-create': {
        const projectId = field(data, 'project_id', 36, true);
        if (!(await query('SELECT id FROM agency_projects WHERE id = ?', [projectId])).length) throw new FormError('Projet introuvable.');
        const assigneeId = field(data, 'assignee_id', 36) || null;
        if (assigneeId && !(await query('SELECT id FROM admins WHERE id = ? AND active = 1', [assigneeId])).length) throw new FormError('Collaborateur introuvable.');
        const id = randomUUID(); const now = new Date().toISOString();
        await execute('INSERT INTO agency_tasks (id, project_id, assignee_id, title, description, priority, due_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, projectId, assigneeId, field(data, 'title', 180, true), field(data, 'description', 10000), 'normal', dateField(field(data, 'due_date', 10)), now, now]);
        await audit(admin.admin_id, 'task.created', 'task', id, `Projet ${projectId}`);
        redirect = `/admin/projets/${projectId}/?saved=1`;
        break;
      }
      case 'task': {
        const id = field(data, 'id', 36, true);
        const [task] = await query<{ project_id: string; assignee_id: string | null; updated_at: string }>('SELECT project_id, assignee_id, updated_at FROM agency_tasks WHERE id = ?', [id]);
        if (!task) throw new FormError('Tâche introuvable.', 404);
        const manager = can(admin.role, 'tasks.manage');
        if (!manager && task.assignee_id !== admin.admin_id) throw new FormError('Vous ne pouvez modifier que vos tâches.', 403);
        const status = field(data, 'status', 30, true);
        if (!(status in taskStatuses)) throw new FormError('Statut invalide.');
        const now = new Date().toISOString();
        const assigneeId = manager ? field(data, 'assignee_id', 36) || null : null;
        const priority = manager ? field(data, 'priority', 20, true) : 'normal';
        if (manager && (!(priority in priorities) || (assigneeId && !(await query('SELECT id FROM admins WHERE id = ? AND active = 1', [assigneeId])).length))) throw new FormError('Responsable ou priorité invalide.');
        const changed = manager
          ? await execute('UPDATE agency_tasks SET title = ?, description = ?, assignee_id = ?, priority = ?, due_date = ?, status = ?, updated_at = ? WHERE id = ? AND updated_at = ?', [field(data, 'title', 180, true), field(data, 'description', 10000), assigneeId, priority, dateField(field(data, 'due_date', 10)), status, now, id, field(data, 'version', 30, true)])
          : await execute('UPDATE agency_tasks SET status = ?, updated_at = ? WHERE id = ? AND updated_at = ?', [status, now, id, field(data, 'version', 30, true)]);
        if (!changed) throw new FormError('Cette tâche a été modifiée dans une autre fenêtre. Rechargez la page.', 409);
        await audit(admin.admin_id, 'task.updated', 'task', id, `Statut ${status}`);
        redirect = `/admin/taches/${id}/?saved=1`;
        break;
      }
      case 'quote-create': {
        const clientId = field(data, 'client_id', 36) || null;
        const leadId = field(data, 'lead_id', 36) || null;
        if (Number(Boolean(clientId)) + Number(Boolean(leadId)) !== 1) throw new FormError('Choisissez un client ou un prospect.');
        if (clientId && !(await query('SELECT id FROM clients WHERE id = ?', [clientId])).length) throw new FormError('Client introuvable.');
        if (leadId && !(await query('SELECT id FROM leads WHERE id = ?', [leadId])).length) throw new FormError('Prospect introuvable.');
        const issued = dateField(field(data, 'issued_at', 10, true))!;
        const expires = dateField(field(data, 'expires_at', 10, true))!;
        if (expires < issued) throw new FormError('La date d’expiration doit suivre la date de création.');
        const descriptions = data.getAll('line_description').map(value => typeof value === 'string' ? value.trim() : '');
        const quantities = data.getAll('line_quantity').map(value => typeof value === 'string' ? value.trim() : '');
        const prices = data.getAll('line_price').map(value => typeof value === 'string' ? value.trim() : '');
        if (descriptions.length !== quantities.length || descriptions.length !== prices.length) throw new FormError('Lignes de devis invalides.');
        const inputs = descriptions.map((description, index) => ({ description, quantity: quantities[index], unitPrice: prices[index] })).filter(item => item.description || item.quantity || item.unitPrice);
        const totals = calculateQuote(inputs, field(data, 'discount', 6) || '0', field(data, 'tax', 6) || '0');
        const id = randomUUID();
        const year = Number(issued.slice(0,4));
        const now = new Date().toISOString();
        const number = await transaction(async db => {
          let changed = await db.run('UPDATE quote_counters SET next_number = next_number + 1 WHERE year = ?', [year]);
          if (!changed) {
            try { await db.run('INSERT INTO quote_counters (year, next_number) VALUES (?, 1)', [year]); }
            catch { changed = await db.run('UPDATE quote_counters SET next_number = next_number + 1 WHERE year = ?', [year]); if (!changed) throw new Error('Quotation counter unavailable.'); }
          }
          const [counter] = await db.rows<{ next_number: number }>('SELECT next_number FROM quote_counters WHERE year = ?', [year]);
          const quoteNumber = `PU-${year}-${String(counter.next_number).padStart(5, '0')}`;
          await db.run('INSERT INTO agency_quotes (id, quote_number, client_id, lead_id, title, issued_at, expires_at, subtotal_minor, discount_bps, discount_minor, tax_bps, tax_minor, total_minor, payment_terms, notes, terms, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, quoteNumber, clientId, leadId, field(data, 'title', 180, true), issued, expires, Number(totals.subtotalMinor), Number(totals.discountBps), Number(totals.discountMinor), Number(totals.taxBps), Number(totals.taxMinor), Number(totals.totalMinor), field(data, 'payment_terms', 500), field(data, 'notes', 10000), field(data, 'terms', 10000), now, now]);
          for (const [index, line] of totals.lines.entries()) await db.run('INSERT INTO quote_lines (id, quote_id, position, description, quantity_milli, unit_price_minor, line_total_minor) VALUES (?, ?, ?, ?, ?, ?, ?)', [randomUUID(), id, index, line.description, Number(line.quantityMilli), Number(line.unitPriceMinor), Number(line.totalMinor)]);
          return quoteNumber;
        });
        await audit(admin.admin_id, 'quote.created', 'quote', id, number);
        redirect = `/admin/devis/${id}/?saved=1`;
        break;
      }
      case 'quote-status': {
        const id = field(data, 'id', 36, true);
        const [quote] = await query<{ status: string; quote_number: string }>('SELECT status, quote_number FROM agency_quotes WHERE id = ?', [id]);
        if (!quote) throw new FormError('Devis introuvable.', 404);
        const next = field(data, 'status', 20, true);
        const transitions: Record<string, string[]> = { draft: ['sent', 'cancelled'], sent: ['accepted', 'rejected', 'expired', 'cancelled'], accepted: [], rejected: [], expired: [], cancelled: [] };
        if (!transitions[quote.status]?.includes(next)) throw new FormError('Ce changement de statut n’est pas autorisé.');
        const reference = next === 'accepted' ? field(data, 'acceptance_reference', 500, true) : '';
        const changed = await execute('UPDATE agency_quotes SET status = ?, acceptance_reference = ?, accepted_at = ?, updated_at = ? WHERE id = ? AND updated_at = ?', [next, reference, next === 'accepted' ? new Date().toISOString() : null, new Date().toISOString(), id, field(data, 'version', 30, true)]);
        if (!changed) throw new FormError('Ce devis a été modifié dans une autre fenêtre. Rechargez la page.', 409);
        await audit(admin.admin_id, 'quote.status', 'quote', id, `${quote.quote_number} · ${next}`);
        redirect = `/admin/devis/${id}/?saved=1`;
        break;
      }
      case 'user-status': {
        const id = field(data, 'id', 36, true);
        if (id === admin.admin_id) throw new FormError('Modifiez votre propre mot de passe depuis Mon compte.');
        const role = field(data, 'role', 32, true) as Role;
        if (!(role in roles)) throw new FormError('Rôle invalide.');
        const active = field(data, 'active', 1, true);
        if (!['0', '1'].includes(active)) throw new FormError('État invalide.');
        const [previous] = await query<{ id: string; email: string; role: string; active: number }>('SELECT id, email, role, active FROM admins WHERE id = ?', [id]);
        if (!previous) throw new FormError('Utilisateur introuvable.', 404);
        if (previous.role === 'super_admin' && previous.active && (role !== 'super_admin' || active === '0')) {
          const [count] = await query<{ total: number }>("SELECT COUNT(*) AS total FROM admins WHERE role = 'super_admin' AND active = 1");
          if (Number(count.total) <= 1) throw new FormError('Conservez au moins un super administrateur actif.');
        }
        await execute('UPDATE admins SET role = ?, active = ? WHERE id = ?', [role, Number(active), id]);
        if (active === '0' || role !== previous.role) await execute('DELETE FROM sessions WHERE admin_id = ?', [id]);
        await audit(admin.admin_id, 'staff.updated', 'staff', id, `${previous.email} · ${role} · ${active === '1' ? 'actif' : 'désactivé'}`);
        redirect = '/admin/utilisateurs/?saved=1';
        break;
      }
      default: throw new FormError('Action inconnue.');
    }
    if (context.request.headers.get('accept')?.includes('application/json')) return json({ ok: true, redirect });
    return context.redirect(redirect, 303);
  } catch (error) { return failure(error); }
};
