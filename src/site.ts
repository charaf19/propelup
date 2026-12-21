const base = import.meta.env.BASE_URL.replace(/\/$/, '');

export const sitePath = (path: string) => `${base}${path}`;

export const routes = {
  home: sitePath('/'),
  about: sitePath('/qui-sommes-nous/'),
  services: sitePath('/nos-expertises/'),
  work: sitePath('/nos-realisations/'),
  contact: sitePath('/contact/'),
  quote: sitePath('/demander-un-devis/'),
  blog: sitePath('/blog/'),
  partners: sitePath('/qui-sommes-nous/#partenaires'),
};

export const navigation = [
  { href: routes.about, label: 'Qui sommes-nous' },
  { href: routes.services, label: 'Nos expertises' },
  { href: routes.work, label: 'Nos réalisations' },
  { href: routes.contact, label: 'Contact' },
  { href: routes.blog, label: 'Journal' },
  { href: routes.quote, label: 'Demander un devis' },
];

export interface FeatureImage {
  image: string;
  alt: string;
}

export const services = [
  {
    id: 'marketing-digital',
    icon: 'chart',
    title: 'Marketing digital & réseaux sociaux',
    description: 'Nous définissons votre stratégie digitale, créons vos contenus et pilotons vos campagnes pour toucher les bons publics.',
    image: 'digital', alt: 'Un tableau de bord sur un ordinateur portable.',
    detail: 'Nous choisissons les canaux, les formats et le rythme de publication en fonction de votre public et de vos objectifs.',
    deliverables: ['Stratégie éditoriale', 'Création de contenus', 'Campagnes et suivi'],
    example: 'marche-de-saison',
  },
  {
    id: 'creation-web',
    icon: 'web',
    title: 'Création & maintenance web',
    description: 'Nous concevons des sites adaptés à vos usages et assurons leur mise à jour au fil de vos besoins.',
    image: 'web', alt: 'Du code affiché sur un écran de travail.',
    detail: 'De la structure aux mises à jour, nous préparons des sites qui restent faciles à parcourir et à faire évoluer.',
    deliverables: ['Site vitrine', 'Catalogue en ligne', 'Maintenance et contenu'],
    example: 'marche-de-saison',
  },
  {
    id: 'identite-visuelle',
    icon: 'design',
    title: 'Design graphique & identité visuelle',
    description: 'Nous créons des identités reconnaissables, du logo à la charte graphique, puis les déclinons sur vos supports.',
    image: 'sketch', alt: 'Des mains esquissent un dessin sur une feuille.',
    detail: 'Nous élaborons un langage visuel composé de couleurs, de typographies et de formes que votre équipe peut réutiliser.',
    deliverables: ['Logo et charte', 'Direction artistique', 'Modèles de communication'],
    example: 'ligne-claire',
  },
  {
    id: 'imprimerie',
    icon: 'print',
    title: 'Imprimerie & supports publicitaires',
    description: 'Nous réalisons vos brochures, affiches et supports de signalétique, avec des formats et des finitions adaptés à leur usage.',
    image: 'print', alt: 'Nuancier imprimé aux dégradés bleus.',
    detail: 'Nous préparons les fichiers, les formats et les finitions en tenant compte de l’endroit et de la façon dont chaque support sera utilisé.',
    deliverables: ['Étiquettes et emballages', 'Affiches et brochures', 'Signalétique'],
    example: 'olives-de-saison',
  },
  {
    id: 'evenementiel',
    icon: 'calendar',
    title: 'Organisation événementielle',
    description: 'Nous concevons et coordonnons vos événements, du choix du format à la mise en place le jour J.',
    image: 'event', alt: 'Une salle de conférence avec une scène et des rangées de sièges.',
    detail: 'Nous pensons le parcours des visiteurs, les temps forts et les supports qui aident chacun à se repérer sur place.',
    deliverables: ['Scénario et programmation', 'Signalétique événementielle', 'Coordination le jour J'],
    example: 'rencontres-cooperatives',
  },
  {
    id: 'audiovisuel',
    icon: 'video',
    title: 'Production audiovisuelle',
    description: 'Nous produisons des photos et des vidéos qui racontent votre projet et trouvent leur place sur vos canaux de diffusion.',
    image: 'film', alt: 'Un appareil photo argentique et sa pellicule.',
    detail: 'Nous cadrons le récit avant le tournage et déclinons les images pour les formats dont vous avez besoin.',
    deliverables: ['Reportage photo', 'Portrait vidéo', 'Formats courts pour les réseaux'],
    example: 'en-mouvement',
  },
  {
    id: 'formation',
    icon: 'training',
    title: 'Formation & accompagnement',
    description: 'Nous aidons vos équipes à prendre en main leurs outils et à développer leurs compétences en communication.',
    image: 'workshop', alt: 'Un groupe travaille ensemble sur une table couverte de notes.',
    detail: 'Nous construisons des ateliers autour de situations concrètes que votre équipe rencontre dans son travail.',
    deliverables: ['Atelier pratique', 'Guides d’utilisation', 'Modèles réutilisables'],
    example: 'rencontres-cooperatives',
  },
  {
    id: 'projets-impact',
    icon: 'impact',
    title: 'Coopératives & projets à impact',
    description: 'Nous aidons les organisations engagées à structurer leur message et à mieux faire connaître leurs initiatives.',
    image: 'grove', alt: 'Des oliviers dans un paysage agricole.',
    detail: 'Nous partons du savoir-faire, des besoins du collectif et des informations utiles aux publics pour choisir les bons supports.',
    deliverables: ['Récit de territoire', 'Catalogue de produits', 'Supports de valorisation'],
    example: 'olives-de-saison',
  },
];
