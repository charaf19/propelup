import { routes, type FeatureImage } from './site';

export const filters = [
  { id: 'all', label: 'Tous les projets' },
  { id: 'identite', label: 'Identité & print' },
  { id: 'digital', label: 'Digital & audiovisuel' },
  { id: 'terrain', label: 'Événement & formation' },
] as const;

export interface Project extends FeatureImage {
  slug: string;
  title: string;
  category: Exclude<(typeof filters)[number]['id'], 'all'>;
  disciplines: string;
  summary: string;
  brief: string;
  direction: string;
  execution: string;
  client?: string;
  results?: string;
  deliverables: string[];
  gallery: FeatureImage[];
}

// These are fictional briefs. Replace them with approved case studies when available.
export const projects: Project[] = [
  {
    slug: 'ligne-claire', title: 'Ligne claire', category: 'identite', disciplines: 'Direction artistique · Identité visuelle',
    image: 'sketch', alt: 'Croquis préparatoires tracés à la main.',
    summary: 'Une identité de marque imaginée pour un studio de décoration indépendant.',
    brief: 'Donner à un jeune studio une identité reconnaissable, du premier rendez-vous à la présentation d’un projet.',
    direction: 'Dessiner une signature typographique et l’associer à une grille souple pour les dossiers, les publications et les imprimés.',
    execution: 'Tester la signature à différentes tailles, puis décliner le système sur une couverture de dossier et un modèle de publication.',
    deliverables: ['Direction artistique', 'Système de logo', 'Modèles de présentation'],
    gallery: [{ image: 'print', alt: 'Nuancier de couleurs imprimées.' }, { image: 'workshop', alt: 'Des personnes comparent des idées et des notes autour d’une table.' }],
  },
  {
    slug: 'marche-de-saison', title: 'Le Marché de saison', category: 'digital', disciplines: 'Catalogue web · Réseaux sociaux',
    image: 'market', alt: 'Étal présenté dans un marché.',
    summary: 'Un catalogue mobile et des contenus pour une épicerie indépendante fictive.',
    brief: 'Permettre à un visiteur de découvrir la sélection du moment et de savoir où retrouver la boutique depuis un téléphone.',
    direction: 'Privilégier des fiches courtes, des informations de disponibilité et des liens simples à partager.',
    execution: 'Prototyper le parcours sur mobile et préparer un modèle de fiche que l’épicerie pourrait mettre à jour au fil des saisons.',
    deliverables: ['Structure du catalogue', 'Fiches produit mobiles', 'Modèles pour les réseaux sociaux'],
    gallery: [{ image: 'digital', alt: 'Écran de travail illustrant la préparation de la communication digitale.' }, { image: 'web', alt: 'Écran de développement affichant du code.' }],
  },
  {
    slug: 'en-mouvement', title: 'En mouvement', category: 'digital', disciplines: 'Portrait vidéo · Formats courts',
    image: 'film', alt: 'Équipement de prise de vue utilisé comme illustration.',
    summary: 'Une piste de film et de formats verticaux pour un studio de design fictif.',
    brief: 'Présenter le travail d’un studio à travers le parcours d’un objet, des premiers essais au résultat final.',
    direction: 'Alterner les plans de gestes et les étapes de fabrication pour construire une narration qui se comprend aussi sans son.',
    execution: 'Préparer un scénario et une liste de plans avec des cadrages qui se déclinent en formats horizontal et vertical.',
    deliverables: ['Storyboard du portrait', 'Liste de plans et entretiens', 'Déclinaisons courtes pour le mobile'],
    gallery: [{ image: 'sketch', alt: 'Premières esquisses sur une feuille.' }, { image: 'workshop', alt: 'Une table de travail avec des notes préparatoires.' }],
  },
  {
    slug: 'olives-de-saison', title: 'Olives de saison', category: 'identite', disciplines: 'Identité visuelle · Emballage',
    image: 'olives', alt: 'Huile d’olive et olives présentées ensemble.',
    summary: 'Une identité et des étiquettes pour une coopérative oléicole imaginaire d’El Kelaa des Sraghna.',
    brief: 'Imaginer une gamme d’huile d’olive pour une coopérative fictive de la province et rendre les informations sur le produit faciles à lire, en rayon comme au marché.',
    direction: 'Associer un vert olive profond à un papier écru et hiérarchiser le nom, la contenance et les informations sur l’origine.',
    execution: 'Comparer les maquettes sur plusieurs formats de bouteille et prévoir une version imprimable de la fiche produit.',
    deliverables: ['Système de logo et palette', 'Maquette d’étiquette', 'Fiche produit imprimable'],
    gallery: [{ image: 'grove', alt: 'Photo d’illustration d’une oliveraie.' }, { image: 'print', alt: 'Nuancier utilisé pour illustrer les choix d’impression.' }],
  },
  {
    slug: 'rencontres-cooperatives', title: 'Rencontres des coopératives', category: 'terrain', disciplines: 'Événement · Formation',
    image: 'workshop', alt: 'Des participants collaborent autour d’une table.',
    summary: 'Un concept de rencontre à El Kelaa des Sraghna avec stands, démonstrations et ateliers pratiques.',
    brief: 'Imaginer une journée où des coopératives présentent leurs produits et échangent sur la façon de les rendre plus visibles.',
    direction: 'Créer un parcours lisible entre les stands et réserver des temps d’atelier à la photographie de produit et à la présentation d’une offre.',
    execution: 'Tracer le parcours sur un plan, clarifier les horaires et préparer des supports réutilisables par les personnes qui animent les ateliers.',
    deliverables: ['Programme et parcours', 'Affiche et signalétique', 'Fiches pratiques pour les ateliers'],
    gallery: [{ image: 'event', alt: 'Salle de conférence, utilisée comme illustration.' }, { image: 'impact', alt: 'Une table de réunion autour de laquelle un groupe échange.' }],
  },
];

export const projectPath = (slug: string) => `${routes.work}${slug}/`;
