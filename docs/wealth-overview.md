# Patrimoine

Folioma conserve le treemap des placements sur l’accueil. La carte **Patrimoine total** ouvre une vue du portefeuille sélectionné et des actifs manuels, également accessible dans la navigation web. Sur mobile, elle ouvre un écran dédié depuis l’accueil, sans ajouter d’onglet.

## Saisie et valorisation

Les actifs manuels sont rattachés au compte : Livret A, LDDS, LEP, PEL, autre épargne, compte courant/liquidités, assurance-vie, épargne retraite, immobilier et autres actifs. Chaque actif contient un nom, un type, une valeur actuelle, une devise (EUR par défaut), un identifiant stable et une date de mise à jour. Plusieurs actifs du même type sont possibles. Les montants à zéro et les virgules décimales françaises sont acceptés ; les valeurs négatives ou non finies sont refusées.

Le total additionne uniquement les positions du **portefeuille actuellement sélectionné** et les actifs manuels du compte, après conversion dans la devise d’affichage. Les autres portefeuilles, même s’ils contiennent les mêmes titres, sont exclus du total, du graphique, de la liste et des alertes de valorisation. Le nom du portefeuille inclus apparaît sur la carte et sur la page. Changer de portefeuille actualise ce périmètre ; les actifs manuels restent comptés une seule fois. Le filtre actions/crypto ne limite pas le patrimoine. Sans portefeuille sélectionné, seuls les actifs manuels sont inclus.

Les rectangles du treemap global représentent les valeurs converties, avec une couleur par catégorie et un détail accessible par sélection. La liste reste utilisable pour les petits rectangles. Les placements indiquent leur portefeuille d’origine et permettent de l’ouvrir. Les autres actifs peuvent être modifiés et supprimés après confirmation.

Un cours ou taux de change manquant conserve l’actif dans la liste avec une valeur indisponible : le total est alors signalé comme partiel. Aucun actif valorisable signifie « Indisponible », alors qu’un patrimoine vide ou entièrement à zéro affiche zéro. Les cours et taux anciens restent signalés. Les erreurs de chargement affichent une erreur plutôt qu’un faux patrimoine vide.

Il s’agit du **total des actifs avant déduction des dettes**. Saisissez uniquement votre part et n’ajoutez pas une assurance-vie ou un autre compte dont les positions sont déjà suivies dans un portefeuille. Cette version ne calcule pas automatiquement les intérêts, n’impose pas de plafonds réglementaires, ne se connecte pas aux banques et ne crée pas d’historique patrimonial.

## API et stockage

- `GET /api/wealth` : `{ portfolios: [{ id, name, stocks }], manualAssets }`, uniquement pour l’utilisateur authentifié.
- `POST /api/wealth/assets` : `{ name, kind, value, currency }`, réponse `201` avec l’actif enregistré.
- `PATCH /api/wealth/assets/:id` : modification non vide des champs éditables ; réponse avec l’actif actualisé.
- `DELETE /api/wealth/assets/:id` : réponse `{ ok: true }`.

Les identifiants exposés sont des UUID. `manual_assets` dispose d’une clé interne `serial`, allouée explicitement sous verrou transactionnel sans appel à `nextval()`. Les lectures et écritures sont limitées au propriétaire ; une référence inexistante ou appartenant à un autre utilisateur retourne `404`. Tous les endpoints sont exposés par `@folioma/api-client`. Les actifs manuels ne sont ni des `UserStock`, ni des données des liens publics de partage.

Les calculs et le contrôleur asynchrone se trouvent dans `@folioma/core`. Chaque session et portefeuille sélectionné disposent de leur contrôleur ; les réponses remplacées ou terminées après déconnexion ne repeuplent pas l’état effacé. L’API fournit la collection complète, puis le contrôleur ne demande les cours et ne valorise que le portefeuille sélectionné. Le moteur géométrique partagé accepte désormais des données génériques, avec un adaptateur conservant l’interface des treemaps boursiers.

## Données locales et synchronisation

Le mobile conserve les actifs invités dans son stockage local, séparément des données du compte. Une connexion affiche les actifs du serveur ; une déconnexion retrouve les actifs locaux. Les modifications authentifiées passent directement par l’API.

`manualAssets` est un champ optionnel des uploads et est inclus dans les téléchargements. Son omission par un ancien client conserve les actifs du serveur. Une liste présente en mode `replace` remplace les actifs du propriétaire, y compris si elle est vide. En mode `merge`, les UUID existants sont mis à jour sans créer de doublons. La validation précède les écritures et l’ensemble de l’import est transactionnel.

Les uploads locaux collectent tous les portefeuilles, leurs historiques et tous les actifs, même si un seul portefeuille est sélectionné. Le remplacement du serveur nécessite la confirmation existante, explicitée sur mobile. Les limites de portefeuilles gratuites restent applicables ; les actifs manuels n’ont pas de quota premium.

## Livraison et vérification

1. Appliquer `apps/backend/drizzle/0016_manual_assets.sql` avec psql et le compte autorisé à modifier le schéma. Le script est réexécutable et accorde les droits de table à `folioma_app`, sans droits de séquence.
2. Déployer le backend avant les clients. Les anciens clients restent compatibles ; leurs synchronisations sans `manualAssets` préservent les nouvelles données.
3. Publier les builds web et mobile. Vérifier avec un compte de test un Livret A, un actif dans une autre devise, plusieurs portefeuilles et une modification visible après actualisation sur un autre client.

La correction du périmètre au portefeuille sélectionné ne nécessite aucune migration supplémentaire ni modification du backend. Elle conserve la collection complète dans les synchronisations.

Les tests `tests/wealth.test.mts` couvrent les totaux, l’exclusion des portefeuilles non sélectionnés et de leurs cours manquants, les changements de portefeuille, les actifs manuels sans portefeuille, les devises, les états incomplets, la géométrie, le stockage invité, les collections complètes et les courses entre sessions. `tests/backend.test.mts` couvre la migration, les droits sans séquence, les opérations authentifiées, les créations concurrentes et les imports compatibles. Les intégrations utilisent uniquement une base locale jetable `folioma_test`, via `FOLIOMA_TEST_DATABASE_URL`.

Validation de la correction du périmètre après intégration du dernier `main` : les 89 tests du dépôt, y compris l’intégration PostgreSQL, passent. Les bibliothèques, le backend, le site web et l’extension compilent ; les vérifications TypeScript séparées passent sur les trois interfaces.

Le navigateur a vérifié les créations, modifications, montants français, valeurs nulles, confirmations, navigation et états partiels à 1440, 1920, 768 et 390 pixels de largeur. L’extension réellement chargée a été vérifiée dans son format 700 × 520, avec persistance locale après réouverture et sélection au clavier. Les composants React Native ont passé les vérifications de rendu et d’interaction avec des contrôles natifs simulés ; aucun simulateur natif n’était disponible pour vérifier le rendu sur appareil. La migration et les builds de production ne sont pas publiés par ces validations locales.
