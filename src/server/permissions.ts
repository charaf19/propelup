export const roles = {
  super_admin: 'Super administrateur',
  commercial: 'Commercial',
  project_manager: 'Responsable de projet',
  content_editor: 'Éditeur de contenu',
  seo_specialist: 'Spécialiste SEO',
  accountant: 'Comptable',
  collaborator: 'Collaborateur',
} as const;

export type Role = keyof typeof roles;
export type Permission = 'dashboard.read' | 'leads.read' | 'leads.manage' | 'clients.read' | 'clients.manage' | 'projects.read' | 'projects.manage' | 'tasks.read' | 'tasks.manage' | 'quotes.read' | 'quotes.manage' | 'posts.read' | 'posts.write' | 'posts.publish' | 'media.read' | 'media.manage' | 'services.read' | 'services.manage' | 'portfolio.read' | 'portfolio.manage' | 'users.manage' | 'audit.read';

const grants: Record<Role, readonly Permission[]> = {
  super_admin: ['dashboard.read', 'leads.read', 'leads.manage', 'clients.read', 'clients.manage', 'projects.read', 'projects.manage', 'tasks.read', 'tasks.manage', 'quotes.read', 'quotes.manage', 'posts.read', 'posts.write', 'posts.publish', 'media.read', 'media.manage', 'services.read', 'services.manage', 'portfolio.read', 'portfolio.manage', 'users.manage', 'audit.read'],
  commercial: ['dashboard.read', 'leads.read', 'leads.manage', 'clients.read', 'clients.manage', 'projects.read', 'quotes.read', 'quotes.manage'],
  project_manager: ['dashboard.read', 'leads.read', 'clients.read', 'projects.read', 'projects.manage', 'tasks.read', 'tasks.manage'],
  content_editor: ['dashboard.read', 'posts.read', 'posts.write', 'posts.publish', 'media.read', 'media.manage', 'services.read', 'services.manage', 'portfolio.read', 'portfolio.manage'],
  seo_specialist: ['dashboard.read', 'posts.read', 'posts.write', 'media.read', 'services.read'],
  accountant: ['dashboard.read', 'leads.read', 'clients.read', 'projects.read', 'quotes.read'],
  collaborator: ['dashboard.read', 'tasks.read'],
};

export function can(role: string, permission: Permission) {
  return role in grants && grants[role as Role].includes(permission);
}

export function routePermission(path: string): Permission | null {
  if (path.startsWith('/admin/recherche') || path.startsWith('/admin/notifications')) return 'dashboard.read';
  if (path.startsWith('/admin/demandes')) return 'leads.read';
  if (path.startsWith('/admin/prospects')) return 'leads.read';
  if (path.startsWith('/admin/clients')) return 'clients.read';
  if (path.startsWith('/admin/projets')) return 'projects.read';
  if (path.startsWith('/admin/taches')) return 'tasks.read';
  if (path.startsWith('/admin/devis')) return 'quotes.read';
  if (path.startsWith('/admin/articles')) return 'posts.read';
  if (path.startsWith('/admin/images')) return 'media.read';
  if (path.startsWith('/admin/expertises')) return 'services.read';
  if (path.startsWith('/admin/realisations')) return 'portfolio.read';
  if (path.startsWith('/admin/utilisateurs')) return 'users.manage';
  if (path.startsWith('/admin/journal-activite')) return 'audit.read';
  if (path === '/admin/' || path === '/admin') return 'dashboard.read';
  return null;
}

export function actionPermission(intent: string): Permission | null {
  if (intent === 'inquiry') return 'leads.manage';
  if (intent === 'lead' || intent === 'lead-create') return 'leads.manage';
  if (intent === 'lead-convert' || intent === 'client' || intent === 'client-create') return 'clients.manage';
  if (intent === 'project' || intent === 'project-create' || intent === 'task-create') return 'projects.manage';
  if (intent === 'task') return 'tasks.read';
  if (intent === 'quote-create' || intent === 'quote-status') return 'quotes.manage';
  if (intent === 'upload' || intent === 'media-alt' || intent === 'image-slot') return 'media.manage';
  if (intent === 'post') return 'posts.write';
  if (intent === 'service') return 'services.manage';
  if (intent === 'portfolio') return 'portfolio.manage';
  if (intent === 'user-create' || intent === 'user-status') return 'users.manage';
  return null;
}
