# Architecture et état de la plateforme

## Exécution

Astro fonctionne en mode serveur avec l’adaptateur Node. Le développement local utilise SQLite dans `data/propelup.sqlite`. En production, `DATABASE_URL` active MySQL. Les images importées et leurs variantes WebP sont stockées dans la base. Les horodatages sont enregistrés en UTC et les dates affichées dans l’interface utilisent `Africa/Casablanca` lorsque l’heure est pertinente.

`src/server/db.ts` initialise les tables historiques, applique les migrations versionnées de `src/server/migrations.ts`, puis fournit `query`, `execute` et `transaction`. SQLite applique les migrations dans une transaction exclusive. MySQL utilise un verrou consultatif et des instructions de migration relançables. Les migrations conservent les données existantes. La migration des prospects relie les anciennes demandes aux nouvelles fiches sans modifier les messages originaux ni les images.

## Modèle actuel

- `admins`, `sessions`, `staff_invitations`, `audit_logs` : comptes, sessions, invitations à usage unique et suivi des modifications.
- `services`, `portfolio_projects`, `posts`, `media`, `image_slots` : contenu public et médias.
- `inquiries`, `leads`, `lead_activities`, `clients` : demandes, suivi commercial et clients.
- `agency_projects`, `agency_tasks` : projets et tâches.
- `agency_quotes`, `quote_lines`, `quote_counters` : propositions commerciales, lignes et numérotation annuelle.

Les montants sont stockés en centimes de MAD, sans calcul en nombres flottants au moment de la saisie. Les informations de démonstration du site public ne deviennent pas automatiquement des clients réels.

## Accès et sécurité

`src/server/permissions.ts` définit les rôles et leurs droits. Le middleware protège les pages privées et `src/pages/admin/action.ts` vérifie aussi les droits lors des écritures. Chaque formulaire d’administration exige une session, une origine autorisée et un jeton CSRF. Les mots de passe sont dérivés avec scrypt. Les invitations stockent uniquement le condensat du jeton, expirent après sept jours et ne peuvent être utilisées qu’une fois. La connexion et l’activation sont limitées en fréquence. Les pages d’administration sont exclues de l’indexation et de la mise en cache.

## Modules livrés

- Blog, images, messages et demandes de devis existants, avec contrôle des droits ajouté.
- Expertises et réalisations éditables, publiées dans les pages publiques sans modifier leur structure visuelle.
- Prospects créés automatiquement à partir des formulaires, étapes commerciales, notes et suivi.
- Conversion d’un prospect en client en conservant son historique.
- Clients, projets et tâches enregistrés dans la base, avec création de tâches types par expertise.
- Invitations des membres, changement de rôle, désactivation et journal d’activité.
- Navigation repliable, recherche dans les dossiers accessibles et notifications calculées à partir des données actuelles.
- Devis commerciaux avec numérotation transactionnelle, calculs exacts en centimes, PDF privé et suivi manuel des statuts et accords. Les PDF utilisent une variante de la police Inter déjà incluse sous licence OFL avec le site.

## Suite du chantier

Le périmètre complet demandé reste plus large que ces modules. Les pages structurées du CMS, les révisions, le pipeline visuel, l’édition des brouillons de devis, l’envoi de devis par e-mail, la facturation, les paiements, le calendrier, les statistiques connectées, l’automatisation et le portail client n’ont pas encore été implémentés. Le passage du statut d’un devis à « envoyé » est un enregistrement manuel après envoi par un canal externe. La référence d’acceptation est saisie par l’équipe et ne remplace pas une preuve conservée dans un dossier client. Aucun chiffre, client ou résultat n’a été inventé pour les remplir. Aucun déploiement de production n’a été effectué.

Avant déploiement, vérifier les migrations et les permissions sur une copie MySQL de l’environnement cible. Le test automatisé actuel couvre SQLite et le serveur Node compilé, mais aucun serveur MySQL n’était disponible pendant ce développement. Sauvegarder la base et tester la restauration avant de mettre à niveau le site en service.
