import MarkdownIt from 'markdown-it';
import { query } from './db';

export const imageSlots: Record<string, string> = {
  'working-together': 'Accueil · image de remplacement vidéo', digital: 'Marketing digital', web: 'Création web',
  sketch: 'Identité visuelle', print: 'Imprimerie et révélation d’accueil', event: 'Événementiel',
  film: 'Audiovisuel', workshop: 'Formation et couverture des expertises', grove: 'Coopératives · oliveraie',
  olives: 'Portfolio · huile d’olive', market: 'Portfolio · marché',
  impact: 'Agence et portfolio · travail collectif',
};
export interface Media { id: string; name: string; alt: string; created_at: string; }
export interface Post { id: string; slug: string; title: string; excerpt: string; body: string; cover_id: string | null; status: string; created_at: string; updated_at: string; published_at: string | null; }
export interface Inquiry { id: string; kind: string; name: string; email: string; organization: string; phone: string; subject: string; message: string; services: string; budget: string; timeline: string; status: string; notes: string; lead_id?: string | null; created_at: string; updated_at: string; }
export const statusLabels: Record<string, string> = { new: 'Nouveau', progress: 'En cours', done: 'Traité', archived: 'Archivé' };
export const dateLabel = (date: string) => new Intl.DateTimeFormat('fr-MA', { dateStyle: 'medium', timeZone: 'Africa/Casablanca' }).format(new Date(date));
export async function imageOverride(slot: string) {
  const [media] = await query<Media>('SELECT media.id, media.alt FROM image_slots JOIN media ON media.id = image_slots.media_id WHERE slot = ?', [slot]);
  return media;
}
export const mediaURL = (id: string, width = 960) => `/media/${id}/${width}.webp`;
const markdown = new MarkdownIt({ html: false, linkify: false, breaks: true });
// Images are selected from the managed library, keeping article content self-contained.
markdown.disable('image');
export const renderArticle = (body: string) => markdown.render(body);
