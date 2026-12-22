export const projectStatuses = {
  planned: 'Planifié', active: 'En cours', waiting: 'En attente', review: 'Validation client', completed: 'Terminé', cancelled: 'Annulé',
} as const;
export const taskStatuses = { todo: 'À faire', doing: 'En cours', review: 'En révision', done: 'Terminé' } as const;
export const priorities = { normal: 'Normale', high: 'Élevée', urgent: 'Urgente' } as const;
export interface AgencyProject { id: string; client_id: string; service_id: string | null; title: string; description: string; manager_id: string | null; start_date: string | null; deadline: string | null; value_minor: number; progress: number; priority: keyof typeof priorities; status: keyof typeof projectStatuses; notes: string; created_at: string; updated_at: string; }
export interface AgencyTask { id: string; project_id: string; assignee_id: string | null; title: string; description: string; priority: keyof typeof priorities; due_date: string | null; status: keyof typeof taskStatuses; created_at: string; updated_at: string; }
export const projectTemplates: Record<string, readonly string[]> = {
  'creation-web': ['Cadrage et arborescence', 'Direction visuelle', 'Développement', 'Recette et validation', 'Mise en ligne'],
  'marketing-digital': ['Audit des canaux', 'Calendrier éditorial', 'Création des contenus', 'Paramétrage des campagnes', 'Analyse et bilan'],
  'identite-visuelle': ['Brief de marque', 'Pistes créatives', 'Identité retenue', 'Déclinaisons', 'Livraison des fichiers'],
  'imprimerie': ['Cahier des charges', 'Création graphique', 'Bon à tirer', 'Production', 'Livraison'],
  'evenementiel': ['Définition du format', 'Planning et fournisseurs', 'Communication', 'Coordination sur place', 'Bilan'],
  'audiovisuel': ['Note d’intention', 'Préproduction', 'Tournage', 'Montage', 'Validation et livraison'],
  'formation': ['Diagnostic des besoins', 'Programme', 'Supports pédagogiques', 'Session', 'Évaluation'],
  'projets-impact': ['Diagnostic du projet', 'Stratégie de communication', 'Production des supports', 'Diffusion', 'Bilan'],
};
