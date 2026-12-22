# Déployer PropelUp sur Hostinger

Ce guide concerne **Hostinger Web App avec Node.js et MySQL**. Le site utilise un serveur Astro pour les formulaires et l’administration ; une publication statique du seul dossier `dist/client` ne suffit pas. Aucun accès Hostinger n’est configuré dans ce dépôt.

## 1. Préparer les fichiers

Sur votre ordinateur, avec Node.js 24 :

```powershell
cd C:\Users\pc\Desktop\propelup
npm ci
npm run check
npm test
git status --short
```

Déployez la branche contenant les changements souhaités. Utilisez une connexion GitHub/GitLab ou une archive **du projet source** contenant `package.json`, `package-lock.json`, `astro.config.mjs`, `src/` et `public/`. Ne mettez jamais `.env`, `data/`, `admin-access.txt` ou `node_modules/` dans l’archive ou dans Git. Le contenu de la base SQLite locale ne se transfère pas automatiquement dans MySQL.

## 2. Créer l’application

Dans hPanel, choisissez **Create site → Web App** et votre domaine. Importez le dépôt privé ou les fichiers source. Vérifiez les paramètres détectés :

| Paramètre | Valeur |
| --- | --- |
| Framework | Astro, mode serveur/backend |
| Runtime | Node.js 24 |
| Gestionnaire | npm |
| Build | `npm run build` |
| Output | `dist` |
| Entry file, si demandé | `server/entry.mjs` si le champ est relatif à `dist`, ou `dist/server/entry.mjs` s’il est relatif à la racine du projet |
| Start command, si demandé | `npm start` |

Laissez Hostinger définir `PORT`. Si un hôte d’écoute est demandé, ajoutez `HOST=0.0.0.0`.

`npm run build` crée réellement `dist/server/entry.mjs`. Le dossier `dist/` est généré au build et exclu de Git : son absence sur GitHub est normale. Si un journal Hostinger recherche `dist/dist/server/entry.mjs`, le préfixe `dist` a été appliqué deux fois : indiquez `server/entry.mjs` dans **Entry file**. Vérifiez le chemin manquant exact du journal avant de modifier d’autres paramètres. Si Hostinger recherche un autre fichier comme `index.js` ou `src/server.js`, remplacez cette valeur par le point d’entrée Astro généré.

## 3. Associer MySQL

Dans **Websites → Manage site → Databases**, ouvrez la carte **Hostinger MySQL** puis choisissez **Create** ou **Assign from plan**. Enregistrez le mot de passe de la base dans votre gestionnaire de mots de passe. L’assistant Hostinger associe la base à l’application et ajoute `DATABASE_URL` automatiquement. Vérifiez que cette variable existe dans les paramètres de l’application avant le démarrage.

Si vous créez la connexion manuellement, ajoutez une variable serveur de cette forme, avec les noms complets de base et d’utilisateur fournis par Hostinger :

```text
DATABASE_URL=mysql://UTILISATEUR:MOT_DE_PASSE@127.0.0.1:3306/NOM_COMPLET_DE_LA_BASE
```

Encodez les caractères réservés du nom d’utilisateur et du mot de passe pour une URL. Ne publiez jamais la valeur réelle. Le code utilise déjà `mysql2` et `DATABASE_URL` dans `src/server/db.ts` ; aucune modification du code de connexion n’est nécessaire. La base doit permettre `CREATE TABLE`, `ALTER TABLE`, `CREATE INDEX`, `SELECT`, `INSERT`, `UPDATE` et `DELETE`. Les migrations s’exécutent au premier démarrage. Sauvegardez une base existante avant de mettre cette version en ligne.

## 4. Ajouter les autres variables

Ajoutez ces variables dans les paramètres **Environment variables** de l’application Hostinger :

| Variable | Valeur |
| --- | --- |
| `SITE_URL` | Origine HTTPS exacte du domaine utilisé, par exemple `https://www.votre-domaine.ma` |
| `ADMIN_EMAIL` | Adresse du premier administrateur |
| `ADMIN_PASSWORD` | Mot de passe initial fort, au moins 14 caractères |
| `HOST` | `0.0.0.0` si demandé |

Les variables `PUBLIC_CONTACT_EMAIL`, `PUBLIC_CONTACT_PHONE`, `PUBLIC_CONTACT_LOCATION`, `PUBLIC_INSTAGRAM_URL` et `PUBLIC_LINKEDIN_URL` complètent la page Contact. Renseignez-les avant le build si vous disposez des coordonnées réelles. N’ajoutez pas `DATA_DIR` pour un déploiement MySQL. Ne définissez pas vous-même `PORT` si Hostinger l’attribue.

`SITE_URL` doit correspondre exactement à l’origine visible dans le navigateur, y compris `www` ou son absence. Les formulaires utilisent cette valeur pour vérifier leur origine ; Astro l’utilise aussi pendant le build pour les URL canoniques. Si vous testez d’abord sur un domaine temporaire, utilisez ce domaine comme `SITE_URL`, puis modifiez la variable et redéployez quand vous passez au domaine définitif.

## 5. Déployer et vérifier

Lancez le déploiement depuis hPanel. Puis vérifiez :

1. `https://votre-domaine/healthz` retourne `{"ok":true}`. Cela indique que l’application peut interroger la base.
2. La page publique et `/admin/login/` s’ouvrent en HTTPS.
3. Connectez-vous avec le premier compte. Il est créé seulement si la table `admins` est vide. Changer ensuite `ADMIN_PASSWORD` dans Hostinger ne réinitialise pas un compte existant ; utilisez **Mon compte**.
4. Envoyez un message de contact et une demande de devis de test. Vérifiez leur apparition dans **Messages**, **Demandes de devis** et **Prospects**.
5. Testez un brouillon de blog, une image et un PDF de devis avec des données de démonstration identifiées comme telles. Vérifiez qu’ils persistent après un redémarrage de l’application.
6. Configurez une sauvegarde MySQL et testez la restauration sur une base séparée avant de traiter des données clients réelles.

Si `/healthz` retourne 503, vérifiez `DATABASE_URL`, l’association de la base, ses droits et les journaux de démarrage Hostinger. Si une connexion manuelle utilise `localhost`, remplacez-le par `127.0.0.1` comme indiqué par Hostinger pour les applications Node récentes. Si les formulaires refusent l’origine, corrigez `SITE_URL`, puis redéployez.

## Données existantes et état du produit

La première base MySQL vide reçoit les expertises et les concepts de portfolio initiaux. Elle ne reçoit pas automatiquement les messages, articles, images ou autres dossiers conservés dans `data/propelup.sqlite` sur l’ordinateur local. Ces enregistrements exigent une migration contrôlée si vous voulez les conserver.

Les modules déjà construits peuvent être hébergés avec cette procédure. Le périmètre plus large du projet, notamment la facturation, les paiements, l’automatisation, les statistiques connectées et le portail client, reste à développer ; voir [ARCHITECTURE.md](ARCHITECTURE.md). Les migrations MySQL n’ont pas encore été vérifiées sur une instance Hostinger réelle.
