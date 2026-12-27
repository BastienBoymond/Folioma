# Préparer mon prochain versement — Premium

Accessible dans **Répartition → Prochain versement** sur le web et **Analyse → Répartition** sur mobile. La page Premium web ouvre directement la fonction via `/dashboard?view=contribution`, compatible avec l’export statique.

L’onglet reste cliquable pour les comptes gratuits. À l’ouverture, un paywall présente un aperçu illustratif flouté, le bénéfice du plan et le prix de 4,99 €/mois. Le bouton « Débloquer avec Premium » ouvre directement Stripe après vérification de l’abonnement et clic explicite. Le retour à la vue d’ensemble reste disponible. Les liens directs et ceux de la page de l’offre passent par le même contrôle : aucun formulaire du plan ni aucune donnée privée ne sont chargés avant l’accès Premium. Les comptes Premium utilisent les placements synchronisés du portefeuille sélectionné. Le budget et les objectifs sont enregistrés par portefeuille et retrouvés sur les deux plateformes. Les filtres Actions/Crypto et la devise d’affichage du dashboard ne modifient pas ce périmètre : le plan utilise tous les placements de ce portefeuille et des euros. Les actifs manuels du patrimoine ne sont pas inclus.

## Calcul

L’utilisateur définit un budget positif en EUR, au centime, et une cible de 0 à 100 % pour chaque placement. Le total doit être exactement 100 %. Les cibles sont vides au premier accès ; le bouton **Reprendre la répartition actuelle** permet de les initialiser explicitement. Cette reprise arrondit à deux décimales avec répartition du reliquat pour conserver 100 %. Le formulaire guide le premier accès : montant, puis reprise de la répartition actuelle ou bouton **Définir mes pourcentages**. Les achats et le solde sont présentés avant les détails avant/après, disponibles à la demande.

Les lots d’un même couple `(assetType, code)` sont regroupés. Deux codes de cotation distincts restent séparés, même s’ils désignent le même ISIN. Un même code en stock et en crypto correspond à deux placements. Le prix d’achat historique n’intervient pas. Les cours sont convertis en EUR via les services de marché existants, notamment les cotations GBX converties une seule fois depuis les pence.

Pour une valeur actuelle `V`, un versement `B`, une cible `tᵢ` et une position de valeur `vᵢ` :

1. Calculer le montant sous cible après versement : `dᵢ = max(0, (V + B) × tᵢ − vᵢ)`.
2. Répartir le budget proportionnellement à ces écarts : `bᵢ = B × dᵢ / Σdᵢ`.
3. Arrondir les enveloppes au centime inférieur, puis les quantités à l’inférieur : parts entières pour les titres, huit décimales pour les cryptos et, sur choix explicite, les fractions de titres.
4. Réserver le coût des quantités au centime supérieur pour conserver le budget. Les différences d’arrondi restent dans le solde en liquidités. Aucun reliquat n’est redistribué automatiquement après l’arrondi des parts.

Le total après versement est toujours `V + B` : les liquidités restantes sont incluses dans le dénominateur des pourcentages, affichées séparément et ne sont jamais masquées par une renormalisation. Les poids des positions peuvent donc totaliser moins de 100 %. Cette méthode proportionnelle ne recherche pas une combinaison optimale de parts entières ; les objectifs peuvent rester hors d’atteinte avec le budget disponible. Les frais, la fiscalité et les variations de cours après le calcul sont exclus.

Exemple fictif : 800 € de A et 200 € de B, cibles 60/40, versement de 300 €, part de B à 20 €. Le plan prépare 15 parts de B, sans achat de A. Les poids deviennent 61,54 % et 38,46 %, pour 1 300 €. Avec seulement 10 € et des parts entières, les 10 € restent en liquidités ; les fractions permettent d’estimer 0,5 part de B.

Un cours ou un taux de conversion absent suspend tout le calcul. Les derniers cours ou taux connus sont utilisables avec leur indication d’ancienneté. La quantité invalide, un budget dépassant 1 milliard d’euros, un total dépassant 10 000 milliards, ou un nombre de fractions non représentable exactement dans les entiers sûrs JavaScript suspendent aussi le calcul. Aucun montant n’est extrapolé depuis les ETF sous-jacents.

## API et conservation

- `GET /api/contribution-plans/:id` : nom du portefeuille, placements groupés avec leurs cours en EUR/dates, paramètres enregistrés et avertissements.
- `PUT /api/contribution-plans/:id` : enregistrement de `{ budget, fractionalShares, targets: [{ key, percent }] }`, avec une entrée unique par placement et au maximum 500 entrées. Le serveur vérifie les cibles contre les positions actuelles.

Les deux routes relisent l’abonnement en base et vérifient la propriété du portefeuille. Session absente ou expirée : 401 ; abonnement insuffisant : 403 ; portefeuille inexistant ou non possédé : 404 ; paramètres invalides : 400. Limite de 60 requêtes par minute et par compte. Toutes les réponses portent `Cache-Control: private, no-store`.

Les méthodes `getContributionPlan` et `saveContributionPlan` de `@folioma/api-client` sont partagées par le web et le mobile. Les types, les calculs et le contrôleur des états résident dans les bibliothèques partagées. Le calcul est local après le chargement autorisé ; les frappes au clavier ne déclenchent aucune écriture. **Enregistrer mon plan** conserve uniquement les paramètres : aucune position, transaction ni contribution réalisée n’est modifiée.

Une modification pendant la sauvegarde reste non enregistrée ; un échec conserve les champs. Un refus 401/403 efface le contexte privé. Les requêtes abandonnées après un changement de compte, de formule ou de portefeuille ne peuvent pas réintroduire l’ancien résultat. L’actualisation recharge les cours et conserve les champs modifiés ; l’ajout ou la suppression d’un placement impose de vérifier les cibles. La suppression du portefeuille supprime aussi son plan.

## Déploiement et validation

Appliquer **`apps/backend/drizzle/0021_contribution_plan.sql` avant le backend**, puis publier les clients. Cette migration réexécutable ajoute uniquement la colonne nullable `portfolios.contribution_plan` en JSONB. Les privilèges existants de la table s’appliquent ; aucun accès aux séquences ni nouveau fournisseur n’est nécessaire. Les anciens clients restent compatibles.

### Rattrapage d’une base existante

**La PR Premium ajoute uniquement `0021_contribution_plan.sql` par rapport à `main`.** L’admin Utilisateurs, l’analyse des ETF, leurs frais, la consolidation et les paywalls n’ajoutent pas d’autre migration. Le cache de marché et les tables d’abonnement existants sont réutilisés.

Si la base de production possède déjà les évolutions jusqu’à `0020`, exécuter ce SQL avec psql, après récupération du code et **avant** le redémarrage du backend :

```sql
ALTER TABLE "portfolios"
  ADD COLUMN IF NOT EXISTS "contribution_plan" jsonb;
```

Si l’état de la base est inconnu, exécuter [l’audit des migrations](../scripts/audit-migrations.sql) avec psql. C’est une requête en lecture seule : elle indique les tables, colonnes et index nommés présents ou manquants pour chaque évolution. Elle ne certifie pas les types, permissions, données de rattrapage ni l’historique d’exécution.

Pour une base Folioma existante, voici l’ordre des évolutions. Appliquer uniquement celles manquantes ou incomplètes, avec le compte autorisé à modifier le schéma :

| Migration | Fonction |
| --- | --- |
| [0010_shared_portfolios.sql](../apps/backend/drizzle/0010_shared_portfolios.sql) | Partage de portefeuilles |
| [0011_simulation_goals.sql](../apps/backend/drizzle/0011_simulation_goals.sql) | Objectifs et suivi des versements |
| [0012_dismissed_contributions.sql](../apps/backend/drizzle/0012_dismissed_contributions.sql) | Versements ignorés |
| [0013_stock_sectors.sql](../apps/backend/drizzle/0013_stock_sectors.sql) | Cache des secteurs |
| [0014_dividend_dashboard.sql](../apps/backend/drizzle/0014_dividend_dashboard.sql) | Version et couverture des dividendes |
| [0015_purchase_currency_and_market_cache.sql](../apps/backend/drizzle/0015_purchase_currency_and_market_cache.sql) | Devises d’achat, versions des valorisations et cache de marché |
| [0016_manual_assets.sql](../apps/backend/drizzle/0016_manual_assets.sql) | Actifs manuels du patrimoine |
| [0017_integrations.sql](../apps/backend/drizzle/0017_integrations.sql) | API, MCP, OAuth et compteurs d’identifiants |
| [0018_analytics.sql](../apps/backend/drizzle/0018_analytics.sql) | Analytics et conversions |
| [0019_anonymous_page_views.sql](../apps/backend/drizzle/0019_anonymous_page_views.sql) | Compteurs anonymes de pages vues |
| [0020_analytics_cta_label.sql](../apps/backend/drizzle/0020_analytics_cta_label.sql) | Origine des boutons de la vitrine |
| [0021_contribution_plan.sql](../apps/backend/drizzle/0021_contribution_plan.sql) | Enregistrement du plan de versement Premium |

Ce rattrapage suppose le schéma initial et les tables d’historique normalisées déjà présents. Ne pas rejouer tout le dossier : `0003_dividends.sql` supprime puis recrée les tables de dividendes. `migrate.sql` et `0000` sont des scripts d’installation initiale, pas des mises à jour d’une base active.

Le déploiement construit les applications et redémarre le serveur, mais **n’applique pas les migrations SQL**. `db:migrate` n’est pas un substitut : le journal Drizzle du dépôt ne répertorie que `0000` à `0002`.

Après fusion de la PR : récupérer le code, appliquer les migrations manquantes dans l’ordre, relancer l’audit, puis redéployer. Pour cette PR, aucun nouveau secret Stripe n’est requis. Le contrôle d’intégrations existant vérifie toujours les paramètres OAuth et les droits nécessaires au déploiement.

Validation locale :

- 243 tests réussis avec PostgreSQL local neuf, aucun ignoré : calculs, conversions, mille variantes de prix/budgets, API, client, concurrence, refus d’accès et React Native.
- Audit structurel en lecture seule vérifié sur les 12 migrations, avec détection de table, colonne et index manquants. Réexécution de `0021` vérifiée sans perte des paramètres existants.
- Sauvegarde réelle par portefeuille vérifiée en PostgreSQL, sans modifier les positions ni les versements réalisés, avec écriture du rôle applicatif dépourvu d’accès aux séquences.
- 45 scénarios navigateur ciblés réussis sous Chromium/WebKit : plan, outils ETF, exposition et parcours Premium. Formats de 320 à 1440 px, paywall au clic et via lien direct, accès Premium, sauvegarde/rechargement/erreur, retour gratuit, paiement explicite, refus d’accès et réponses tardives.
- Bibliothèques construites avant les applications ; TypeScript web/mobile/backend/vitrine, build backend et export statique web réussis. L’avertissement Next.js SWC/`ENOWORKSPACES` préexistant reste présent, avec sortie zéro et lockfile inchangé.

Les captures et tests navigateur utilisent des données fictives. Aucun appareil natif réel ni compte de production n’a été validé. Les alertes, le bilan mensuel et un suivi de conversion spécifique à cette fonction restent des étapes ultérieures.
