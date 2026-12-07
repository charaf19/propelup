# PropelUp Agency

Site vitrine en français construit avec Astro et TypeScript. Astro génère les pages HTML et leurs fichiers statiques dans `dist/`. Le site peut être hébergé sur Hostinger ou sur tout autre hébergement statique avec une adresse HTTPS.

## Développer en local

Utilisez Node.js 24 et npm. Depuis le dossier du projet, exécutez `npm ci`, puis `npm run dev`. `npm run check` vérifie le code, `npm run build` génère le site et `npm run preview` sert cette version pour la vérifier avant publication.

Les pages se trouvent dans `src/pages/` et les composants dans `src/components/`. La navigation et les huit expertises, partagées avec la boîte à outils, la page Expertises et le formulaire de devis, se modifient dans `src/site.ts`. Les styles de la boîte et de la page Expertises sont regroupés dans `src/styles/expertise.css`. Le portfolio se modifie dans `src/portfolio.ts`. Les champs facultatifs `client` et `results` sont réservés aux informations vérifiées. Les ressources locales et les styles partagés se trouvent dans `public/assets/`. [Crédits et licences](CREDITS.md)

La vidéo de fond est hébergée avec les autres fichiers du site dans `public/assets/videos/` et joue en boucle sans son. L’image d’accueil s’affiche si la lecture échoue ou si l’économie de données est activée. La préférence système de réduction des animations ou le bouton « Réduire les animations » du site affiche aussi cette image.

## Déployer

### Hostinger Web App

Dans **Websites → Create site → Web App**, choisissez `propelupagency.com`. Importez le dépôt ou téléversez `propelup-astro-source.zip`. Vérifiez les paramètres avant de déployer.

| Paramètre | Valeur |
| --- | --- |
| Framework preset | Astro |
| Node.js | 24.x |
| Dossier racine | Racine du projet |
| Gestionnaire de paquets | npm |
| Commande de compilation | `npm run build` |
| Dossier de sortie | `dist` |

Configurez les variables des formulaires avant la compilation si vous souhaitez activer les envois. La version statique ne demande pas de fichier de démarrage. [Documentation Hostinger Web App](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)

### Gestionnaire de fichiers ou autre hébergeur statique

Extrayez `propelup-static.zip` à la racine du site, dans `public_html` chez Hostinger. Placez `index.html`, `assets/` et les dossiers des pages au même niveau. Si vous générez votre propre version, téléversez le contenu de `dist/`. [Documentation du gestionnaire de fichiers Hostinger](https://www.hostinger.com/support/4548688-basic-actions-in-the-file-manager-in-hostinger/)

Vérifiez que `www.propelupagency.com` affiche le site en HTTPS. Si vous retenez une autre adresse principale, modifiez `site` dans `astro.config.mjs` pour que l’adresse canonique et l’aperçu de partage pointent vers elle.

## Configurer le contact et les formulaires

1. Créez vos formulaires Formspree et renseignez l’adresse de réception de l’agence. Copiez les URL publiques au format `https://formspree.io/f/…`. [Configuration Formspree](https://formspree.io/html/)
2. Définissez `PUBLIC_CONTACT_ENDPOINT` pour le contact et `PUBLIC_QUOTE_ENDPOINT` pour le devis. `PUBLIC_FORM_ENDPOINT` sert d’adresse commune lorsqu’une adresse spécifique est absente. En local, copiez `.env.example` dans `.env`, puis relancez `npm run build` après configuration. Pour configurer l’archive statique directement, ajoutez `action="https://formspree.io/f/VOTRE_ID"` à la balise `<form data-inquiry-form>` correspondante dans `contact/index.html` ou `demander-un-devis/index.html`.
3. Les variables `PUBLIC_CONTACT_EMAIL`, `PUBLIC_CONTACT_PHONE`, `PUBLIC_CONTACT_LOCATION`, `PUBLIC_INSTAGRAM_URL` et `PUBLIC_LINKEDIN_URL` remplacent les coordonnées de démonstration de la page Contact.
4. Sur le domaine publié, testez les deux formulaires et vérifiez la réception dans votre tableau de bord et dans la boîte de l’agence.

Les envois s’activent après configuration des URL. Le champ `type_demande` distingue le contact général du devis. Les choix de services du devis sont transmis ensemble. Les confirmations suivent l’accusé de réception du service. Une autre adresse de réception peut être utilisée si elle accepte un `POST` en `multipart/form-data`, autorise les requêtes du domaine et répond en JSON avec `{"ok":true}` après réception.

Le logo de référence, les logos des partenaires, les coordonnées directes et les liens légaux pourront être intégrés dans les composants correspondants quand ces éléments auront été confirmés.
