# Acquisition via les assistants

Le premier lot couvre la vitrine bilingue et l’analytics web. La référence transmise est de **14 visiteurs et 9 inscriptions sur 30 jours**, sans preuve que ces compteurs décrivent une même cohorte. Aucun objectif chiffré de citations ou de conversion n’est déduit de ce petit échantillon.

## Pages publiées par le build

| Guide | Français | Anglais | Action principale |
| --- | --- | --- | --- |
| PEA et ETF | `/fr/suivi-portefeuille-pea-etf` | `/en/pea-etf-portfolio-tracker` | Inscription gratuite |
| Import PDF/CSV | `/fr/import-portefeuille-pdf-csv` | `/en/import-portfolio-pdf-csv` | Inscription gratuite |
| Assistants | `/fr/portefeuille-chatgpt-claude` | `/en/chatgpt-claude-portfolio` | Tarifs Premium |

Les prix et destinations produit restent inchangés. Le guide assistants décrit une connexion personnalisée OAuth/MCP, ses prérequis, ses permissions et des exemples en lecture seule. La date de révision se trouve dans `GUIDE_REVIEWED_AT` ; la modifier uniquement après une nouvelle vérification du contenu et des procédures officielles liées dans le guide.

`libs/core/src/marketing-routes.ts` est la source des routes, du sitemap, des liens de langues et des chemins publics autorisés en analytics. `npm run build:vitrine` produit 16 pages HTML complètes, une page 404, le sitemap et le `.htaccess` final. React hydrate ce contenu. Les FAQ utilisent `details/summary` et les liens restent utilisables sans JavaScript. Le titre, la description, l’URL canonique, les liens de langues et les données structurées sont aussi actualisés lors des navigations internes.

Les fichiers sont plats (`fr.html`, `fr/guide.html`, etc.). Apache expose les URL sans extension ni barre finale, redirige `/` vers `/fr` en conservant les paramètres, et renvoie le statut 404 pour les adresses inconnues. `mod_rewrite`, `AllowOverride` et les options du `.htaccess` doivent être autorisés. Le serveur Vite de développement sert au travail interactif ; le serveur de preview reproduit ces statuts pour tester le build.

## Validation et déploiement

Avant publication :

```sh
npm ci
npm run typecheck
npm run build:backend
npm run build:web
npm run build:vitrine
npm run test:analytics:web
npm run test:vitrine
npm run test:vitrine:static
```

Les tests de cohortes nécessitent une base PostgreSQL **locale et jetable** nommée `folioma_test`, préparée avec `npm run test:db:prepare`. Pour les exécuter sans lancer les suites métier sans rapport :

```sh
FOLIOMA_TEST_DATABASE_URL=postgresql://127.0.0.1:PORT/folioma_test npx tsx --test --test-concurrency=1 tests/analytics.test.mts tests/ai-acquisition.test.mts
```

`test:vitrine:static` contrôle les 16 réponses HTML, les métadonnées, le sitemap, les redirections, les 404, les FAQ et les liens dans Chromium et WebKit, à 320 et 1440 px, avec et sans JavaScript. WebKit utilise un autre fuseau pour détecter les divergences d’hydratation. Pour exercer les règles Apache, servir `apps/site-vitrine/dist` avec le `.htaccess` autorisé et définir `STATIC_SITE_URL=https://adresse-du-serveur-de-test`.

Ordre de publication :

1. Construire les bibliothèques et applications. Aucune nouvelle variable ni migration SQL n’est requise pour ce lot sur une installation analytics à jour.
2. Déployer et redémarrer le backend ; contrôler `/api/health`. L’ancien backend refuse `landingPage` dans son schéma strict. L’ancien frontend reste compatible avec le backend mis à jour.
3. Publier l’application web, puis **tout** `apps/site-vitrine/dist/`, y compris `.htaccess`. Copier le dossier avec `cp -R apps/site-vitrine/dist/. <racine publique>/` pour inclure ce fichier caché.
4. Contrôler les réponses HTTP publiques : `/fr` et les six guides en 200 avec leur contenu dès le HTML ; `/` avec une query en 301 vers `/fr` sans perte des paramètres ; une URL inconnue en 404 ; sitemap et robots accessibles. Vérifier également l’absence de règles CDN contradictoires ou de cache de l’ancien HTML.
5. Avec un compte de test non administrateur, suivre un lien UTM, accepter l’audience, s’inscrire et ajouter un actif. Vérifier le regroupement assistant/page et la cohorte encore en observation. Refaire le parcours avec refus : pas d’attribution détaillée conservée. Tester les paiements seulement dans l’environnement Stripe de test prévu à cet effet.

Les contrôles locaux ne prouvent ni un déploiement public ni une connexion effective dans un compte ChatGPT/Claude. L’accès des robots et le contenu HTML facilitent la découverte sans garantir une citation. La publication et les vérifications publiques doivent être consignées avec leur date et la révision livrée.

## Suivi sur 30 jours

À la publication, noter la date et conserver la vue **30 jours** de `/admin/analytics`. À J+30 et J+60, relever les mêmes indicateurs et les dates exactes affichées :

| Assistant et page d’arrivée | Visiteurs suivis | Inscriptions | Premiers actifs | Premiers paiements | Inscrits avec 7 jours complets | Activation sous 7 jours | Paiement sous 7 jours |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Une ligne par assistant et page, y compris « Page inconnue » | | | | | | | |

Comparer les volumes sur des fenêtres de même durée et les taux avec leur dénominateur affiché. Les inscrits des sept derniers jours ne participent pas encore aux taux ; les compteurs d’activité restent indépendants de ces cohortes. Ne pas additionner les visiteurs des lignes comme un total de personnes uniques et ne pas diviser les inscriptions par les visiteurs pour annoncer un taux de conversion par cohorte.

Enrichir en priorité les guides qui apportent des inscriptions puis des premiers actifs. Pour une page visitée sans activation, revoir sa promesse et la clarté de ses étapes. Pour une page utile mais peu visitée, renforcer les liens internes et les réponses aux questions réellement remontées par les utilisateurs. Les questions saisies dans les assistants ne sont pas collectées par ce dispositif.
