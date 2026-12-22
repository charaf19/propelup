# PropelUp Agency

Site en français avec Astro, TypeScript et un espace administrateur. Les pages, le blog, les images et les formulaires sont servis par Node.js. L’administration est accessible à /admin/.

L’espace de gestion permet de modifier les expertises et les réalisations, suivre les prospects, convertir les prospects en clients, créer des projets et des tâches, inviter des collaborateurs et consulter un journal d’activité. Consultez [l’architecture et l’état des modules](docs/ARCHITECTURE.md) avant une mise en production.

## Développement local

Utilisez Node.js 24.

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Si .env existe déjà, conservez ce fichier. Renseignez ADMIN_EMAIL et ADMIN_PASSWORD dans .env avant le premier accès à /admin/. Le mot de passe doit contenir au moins 14 caractères. Un compte est créé uniquement lorsque la table des administrateurs est vide. Le mot de passe enregistré est dérivé avec scrypt. Modifier ensuite ADMIN_PASSWORD ne change pas le compte existant. Utilisez « Mon compte » dans l’administration.

L’installation locale préparée pour ce projet contient ses identifiants dans admin-access.txt. Ce fichier, .env et data/ sont exclus de Git et de l’archive de déploiement.

Sans DATABASE_URL, le développement local crée data/propelup.sqlite. Les données de test des vérifications sont stockées dans un dossier temporaire séparé.

## Utiliser l’administration

- La vue d’ensemble affiche les nouvelles demandes de devis, les nouveaux messages et les contenus publiés.
- Les pages Devis et Messages proposent recherche, filtre par statut, détails de la demande et notes privées. Les statuts disponibles sont Nouveau, En cours, Traité et Archivé. « Répondre par e-mail » ouvre votre application de messagerie.
- Images du site permet d’importer des JPEG, PNG et WebP, de modifier leur description accessible et de les associer aux emplacements existants. « Image d’origine » rétablit le visuel initial. Les photos partagées par plusieurs pages sont remplacées sur toutes ces pages.
- Le blog propose titre, résumé, texte Markdown, couverture, brouillon, aperçu privé et publication. Passer un article publié en brouillon le retire du journal public. Son adresse reste fixe après la première publication.
- Expertises et Réalisations pilotent les pages publiques correspondantes. Les réalisations liées à un client réel nécessitent la confirmation de son accord avant publication.
- Les formulaires alimentent le tableau des prospects. Chaque demande conserve son contenu original et un lien vers sa fiche prospect. La conversion en client conserve ce lien et l’historique des demandes.
- Projets et Tâches suivent les clients. La création d’un projet peut ajouter des tâches types selon l’expertise choisie. Les collaborateurs peuvent mettre à jour l’état des tâches qui leur sont attribuées.
- Utilisateurs permet d’inviter un membre de l’équipe avec un lien valable sept jours. Le lien n’est affiché qu’une fois et doit être transmis par l’administrateur. L’activation choisit un mot de passe personnel.
- Journal d’activité indique les modifications effectuées sur les contenus et les dossiers suivis.
- Les devis commerciaux sont créés séparément des demandes reçues sur le site. La numérotation annuelle est attribuée dans une transaction. Les lignes, remises et taxes sont calculées en centimes de MAD. Chaque devis possède un PDF privé téléchargeable. Les changements de statut enregistrent une référence d’accord lors d’une acceptation signalée par l’équipe.
- La recherche parcourt les dossiers et contenus autorisés pour le rôle connecté. Les notifications signalent les nouvelles demandes, les suivis arrivés à échéance et les tâches en retard à partir des données actuelles.
- Les articles publiés apparaissent immédiatement dans /blog/ et dans leur page dédiée.
- Les deux formulaires publics enregistrent les demandes dans la base utilisée par l’administration. Une confirmation s’affiche après l’enregistrement. Les anciens paramètres Formspree ne sont plus utilisés. Les demandes historiques chez un prestataire externe doivent être importées séparément si nécessaire.
- Le suivi et les articles refusent d’écraser une version modifiée dans une autre fenêtre. Un message permet de conserver le texte saisi avant de recharger.

Les sessions durent huit heures. La déconnexion révoque la session courante. Un changement de mot de passe révoque toutes les sessions du compte. Les pages privées demandent une authentification, interdisent la mise en cache et sont exclues de l’indexation. Les rôles limitent les pages et les actions côté serveur.

## Déploiement Hostinger Node.js

Déployez le dépôt Git ou une archive des fichiers source dans une application Node.js Hostinger. Choisissez le preset Astro côté serveur. Le guide détaillé est dans [docs/HOSTINGER.md](docs/HOSTINGER.md).

| Paramètre | Valeur |
| --- | --- |
| Version Node.js | 24.x |
| Commande de compilation | npm run build |
| Commande de démarrage | npm start |
| Point d’entrée généré, depuis la racine du projet | dist/server/entry.mjs |
| Dossier généré | dist |
| Adresse d’écoute | HOST=0.0.0.0 |
| Port | Le PORT attribué par l’hébergeur |

Créez ou associez une base MySQL dans Hostinger, puis configurez ces variables serveur.

| Variable | Utilisation |
| --- | --- |
| DATABASE_URL | mysql://utilisateur:mot-de-passe@hote:3306/base |
| SITE_URL | Origine publique HTTPS, par exemple https://www.propelupagency.com |
| ADMIN_EMAIL | Adresse du premier administrateur |
| ADMIN_PASSWORD | Mot de passe initial unique de 14 caractères minimum |
| HOST | 0.0.0.0 |

Hostinger peut ajouter `DATABASE_URL` automatiquement quand la base est associée à l’application. Si vous la renseignez manuellement, utilisez les informations fournies par Hostinger et encodez les caractères spéciaux du nom d’utilisateur et du mot de passe. Les tables sont créées automatiquement au démarrage avec CREATE TABLE IF NOT EXISTS et des migrations versionnées. Le compte de base doit disposer des autorisations de création, modification du schéma et des index, lecture, insertion, modification et suppression. Sauvegardez la base avant la première mise à niveau.

Les images importées, leurs variantes optimisées, les articles, les demandes et les sessions sont stockés dans MySQL. Ils survivent aux remplacements des fichiers de l’application. Les originaux sont réencodés en WebP en trois tailles et leurs métadonnées sont retirées. Les sauvegardes de la base doivent inclure les colonnes binaires des images.

Le serveur exige DATABASE_URL en production, ou un DATA_DIR explicitement configuré pour SQLite sur un stockage persistant. Sur Hostinger avec déploiements gérés, utilisez MySQL. Sur un VPS, DATA_DIR peut désigner un répertoire durable situé hors du dossier remplacé lors d’un déploiement. Le fonctionnement SQLite vise une seule instance de serveur.

Après le premier accès et la création du compte, ADMIN_PASSWORD peut être retiré des variables de l’hébergeur. Vérifiez la réception d’une demande de contact, d’un devis, puis une publication et un remplacement d’image sur le domaine HTTPS final.

Le site avec administration requiert un processus Node.js et une base persistante. L’ancienne archive statique correspond à la version antérieure du site.

Documentation officielle
- [Déployer Astro sur Hostinger](https://docs.astro.build/en/guides/deploy/hostinger/)
- [Connecter MySQL à une application Hostinger Node.js](https://www.hostinger.com/support/connecting-a-hostinger-mysql-database-to-a-node-js-application/)

## Vérification et organisation

npm run check vérifie les types et les composants. npm test compile l’application puis exécute le test d’intégration avec une base SQLite temporaire, incluant la préservation d’anciennes demandes et images. npm run build génère l’application. npm start lance la version compilée.

Les pages se trouvent dans src/pages/, les composants dans src/components/ et la logique serveur dans src/server/. src/site.ts et src/portfolio.ts servent de données initiales pour les expertises et les concepts du portfolio. Après migration, les pages publiques utilisent les enregistrements de la base. src/styles/admin.css contient les styles de l’administration. Les styles publics partagés restent dans public/assets/.

Les coordonnées publiques de démonstration se remplacent avec les variables PUBLIC_CONTACT_EMAIL, PUBLIC_CONTACT_PHONE, PUBLIC_CONTACT_LOCATION, PUBLIC_INSTAGRAM_URL et PUBLIC_LINKEDIN_URL. Configurez ces valeurs avant la compilation. `SITE_URL` détermine aussi le domaine canonique au moment de la compilation ; redéployez après un changement de domaine.

La vidéo locale joue en boucle sans son et respecte la réduction des animations. [Crédits et licences](CREDITS.md)
