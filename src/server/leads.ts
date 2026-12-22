export const stages = {
  new: 'Nouveau', contacted: 'Contacté', qualified: 'Qualifié', quoted: 'Devis envoyé',
  negotiating: 'En négociation', won: 'Gagné', lost: 'Perdu', archived: 'Archivé',
} as const;
export type Stage = keyof typeof stages;
export interface Lead {
  id: string; name: string; email: string; company: string; phone: string; website: string;
  services: string; budget: string; description: string; deadline: string; source: string;
  stage: Stage; priority: string; value_minor: number; follow_up_at: string | null;
  notes: string; lost_reason: string; client_id: string | null; created_at: string; updated_at: string;
}
