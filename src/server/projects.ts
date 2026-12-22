import { query } from './db';
import type { Project } from '../portfolio';

export interface ManagedProject extends Project {
  status: 'draft' | 'published' | 'archived';
  display_order: number;
  client_approved: boolean;
  featured: boolean;
  seo_title: string;
  seo_description: string;
  updated_at: string;
}

interface ProjectRecord {
  slug: string;
  data_json: string;
  status: ManagedProject['status'];
  display_order: number;
  client_approved: number;
  featured: number;
  seo_title: string;
  seo_description: string;
  updated_at: string;
}

export async function getProjects(includeUnpublished = false): Promise<ManagedProject[]> {
  const rows = await query<ProjectRecord>(`SELECT * FROM portfolio_projects ${includeUnpublished ? '' : "WHERE status = 'published'"} ORDER BY display_order, slug`);
  return rows.map(row => ({ ...JSON.parse(row.data_json) as Project, ...row, client_approved: Boolean(row.client_approved), featured: Boolean(row.featured) }));
}
