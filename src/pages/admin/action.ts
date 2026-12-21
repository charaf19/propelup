import type { APIRoute } from 'astro';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { execute, query } from '../../server/db';
import { sameOrigin, verifyPassword, hashPassword } from '../../server/auth';
import { readForm, field, json, failure, FormError } from '../../server/forms';
import { imageSlots, statusLabels, type Post } from '../../server/content';

export const POST: APIRoute = async context => {
  try {
    const admin = context.locals.admin;
    if (!admin || !sameOrigin(context)) throw new FormError('Session invalide. Reconnectez-vous.', 403);
    const data = await readForm(context.request, 8 * 1024 * 1024 + 64000);
    if (field(data, 'csrf', 64) !== admin.csrf) throw new FormError('Session invalide. Rechargez la page.', 403);
    const intent = field(data, 'intent', 30, true);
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
        break;
      }
      case 'inquiry': {
        const id = field(data, 'id', 36, true);
        const status = field(data, 'status', 20, true);
        if (!(status in statusLabels)) throw new FormError('Statut invalide.');
        const changed = await execute('UPDATE inquiries SET status = ?, notes = ?, updated_at = ? WHERE id = ? AND updated_at = ?', [status, field(data, 'notes', 10000), new Date().toISOString(), id, field(data, 'version', 30, true)]);
        if (!changed) throw new FormError('Cette demande a été modifiée. Rechargez la page avant de réessayer.', 409);
        redirect = `/admin/demandes/${id}/?saved=1`;
        break;
      }
      default: throw new FormError('Action inconnue.');
    }
    if (context.request.headers.get('accept')?.includes('application/json')) return json({ ok: true, redirect });
    return context.redirect(redirect, 303);
  } catch (error) { return failure(error); }
};
