import { query } from './db';
import type { FeatureImage } from '../site';

export interface Service extends FeatureImage {
  id: string;
  slug: string;
  title: string;
  description: string;
  detail: string;
  icon: string;
  deliverables: string[];
  example: string;
  featured: boolean;
  active: boolean;
  display_order: number;
  seo_title: string;
  seo_description: string;
  updated_at: string;
}

type ServiceRecord = Omit<Service, 'deliverables' | 'featured' | 'active'> & {
  deliverables: string;
  featured: number;
  active: number;
};

export async function getServices(includeInactive = false): Promise<Service[]> {
  const rows = await query<ServiceRecord>(`SELECT * FROM services ${includeInactive ? '' : 'WHERE active = 1'} ORDER BY display_order, id`);
  return rows.map(row => ({
    ...row,
    deliverables: JSON.parse(row.deliverables) as string[],
    featured: Boolean(row.featured),
    active: Boolean(row.active),
  }));
}
