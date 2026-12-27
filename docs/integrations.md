# API et assistants IA Folioma

**Folioma est une application de suivi de patrimoine et de portefeuilles d’investissement.** Elle permet de consulter les placements et actifs renseignés ou importés, suivre leur valorisation, analyser leur répartition et suivre les objectifs d’épargne. L’historique disponible décrit l’évolution des portefeuilles. Folioma n’est pas un courtier : ses écritures modifient les données de suivi, sans exécuter d’achat, de vente ou de transfert d’argent.

Les comptes Premium peuvent partager leurs données synchronisées avec un outil personnel ou un assistant. L’accès couvre tous les portefeuilles, objectifs et actifs manuels du compte, actuels et futurs. Les données invitées deviennent accessibles après la synchronisation cloud habituelle.

Deux permissions sont proposées : **Lecture seule** (par défaut) et **Lecture et écriture** (choix explicite). L’écriture crée, modifie et supprime directement les données suivies. Folioma ne demande aucune validation supplémentaire pour chaque opération ; l’assistant peut appliquer ses propres confirmations. Aucun ordre de bourse n’est exécuté.

## Créer une clé API

Sur le web ou dans l’application mobile, ouvrez **API et assistants IA**. Donnez un nom à la clé, choisissez sa permission et son expiration. La valeur secrète est affichée une seule fois. Folioma conserve uniquement son empreinte SHA-256. L’expiration par défaut est de 90 jours ; l’API de gestion accepte de 1 à 365 jours.

Vous pouvez consulter l’expiration, la dernière utilisation, les assistants connectés et les 50 dernières modifications. **Révoquer** prend effet dès la requête suivante. Un retour à l’offre gratuite suspend immédiatement l’utilisation des accès ; leur consultation et leur révocation restent possibles. Pour changer les permissions, remplacez la clé ou reconnectez l’assistant. La reconnexion du même client OAuth pour ce compte révoque ses anciens accès, y compris ses anciens jetons en écriture.

## Connecter ChatGPT ou Claude

URL distante : `https://VOTRE_INSTANCE/mcp`, où `VOTRE_INSTANCE` correspond à `INTEGRATIONS_ORIGIN`. La connexion OAuth doit être configurée par l’administrateur de l’instance avant utilisation.

- **ChatGPT web** : activez le mode développeur dans les paramètres, créez une connexion MCP personnalisée, indiquez l’URL et choisissez OAuth. Connectez-vous à Folioma dans le navigateur, puis sélectionnez la permission. La disponibilité de ces paramètres dépend de votre compte et des réglages de votre organisation. Voir la [documentation officielle du mode développeur](https://developers.openai.com/api/docs/guides/developer-mode).
- **Claude** : dans Paramètres → Connecteurs, ajoutez un connecteur personnalisé avec cette URL, puis utilisez Connecter. Connectez-vous à Folioma et choisissez la permission. Voir le [guide officiel des connecteurs personnalisés](https://support.claude.com/fr/articles/11175166-commencer-avec-les-connecteurs-personnalises-utilisant-mcp-distant).

La clé personnelle n’est pas nécessaire pour ces connexions : le navigateur utilise l’authentification Folioma habituelle. L’option écriture apparaît lorsque l’assistant demande `folioma:write` en plus de `folioma:read`. Une connexion en lecture seule peut répondre à « Analyse la concentration de mon portefeuille » ou « Compare mon allocation à mon objectif ». Une connexion en écriture peut aussi modifier les données suivies, dans les limites des outils disponibles.

Cette livraison utilise des connexions personnalisées. Elle ne publie aucune entrée dans les catalogues ChatGPT ou Claude et n’ajoute aucun moteur de recommandations financières.

## Connecter un client MCP avec une clé existante (ex. Composio)

Une clé API Folioma existante peut également authentifier une connexion MCP. Par exemple, dans la configuration d’un serveur MCP personnalisé Composio, utilisez :

| Paramètre | Valeur |
| --- | --- |
| Nom conseillé | `Folioma — Suivi de patrimoine` |
| URL MCP | `https://VOTRE_INSTANCE/mcp` |
| Authentification | `API key` |
| Header | `Authorization` |
| Format | `Bearer {{generic_api_key}}` |

Composio remplace `{{generic_api_key}}` par la clé du compte connecté et envoie `Authorization: Bearer …` à Folioma. Saisissez la clé seule, sans ajouter `Bearer`, **uniquement dans le formulaire sécurisé Composio**. Ne la transmettez jamais dans le chat, une URL, le code, les tests ou les logs. Voir le [guide officiel Custom MCP de Composio](https://docs.composio.dev/docs/extending-sessions/custom-mcp).

Les outils proposés dépendent de la permission de la clé : lecture seule ou lecture et écriture. L’expiration, la révocation, l’isolation du compte et l’abonnement Premium restent appliqués. La même clé partage sa limite de requêtes entre REST et MCP. `/api/v1` est une API REST et ne peut pas remplacer l’URL MCP. OAuth reste disponible sur `/mcp`, notamment pour les connexions ChatGPT et Claude décrites ci-dessus.

Une fois le compte connecté depuis le formulaire Composio, vérifiez la découverte des outils, puis demandez un appel en lecture seule à `list_portfolios`. La réussite de tests locaux ne confirme pas à elle seule le fonctionnement de la connexion hébergée.

## API REST versionnée

Base : `https://VOTRE_INSTANCE/api/v1`. Envoyez `Authorization: Bearer VOTRE_CLE` et, pour un corps JSON, `Content-Type: application/json`. Les clés personnelles servent à cette API et à `/mcp` ; les jetons OAuth restent liés à la seule ressource `/mcp`. Aucun de ces identifiants ne permet de gérer l’authentification, la facturation ou les autres identifiants du compte.

| Méthode et chemin (relatif à `/api/v1`) | Entrée / résultat |
| --- | --- |
| `GET /portfolios` | Collection paginée `{items,total,offset,limit}` ; chaque portefeuille expose `id` (chaîne), `name`, `isActive`, `updatedAt`. |
| `GET /portfolios/:id` | Portefeuille, `holdings` enregistrés, `stocks` valorisés, allocation et métadonnées de valorisation. |
| `POST /portfolios` | `{name}` ; renvoie le portefeuille créé, statut 201. |
| `PATCH /portfolios/:id` | `{name}` ; renvoie le portefeuille renommé. |
| `DELETE /portfolios/:id` | `{ok:true}` ; le dernier portefeuille ne peut être supprimé (409). La suppression du portefeuille actif sélectionne celui ayant le plus petit identifiant restant. |
| `GET /portfolios/:id/holdings` | Collection paginée des positions, même sans cours disponible. |
| `POST /portfolios/:id/holdings` | `{code,shares,costBasis,costBasisCurrency?,assetType?}` ; renvoie une position, statut 201. `assetType` : `stock` ou `crypto`. |
| `PATCH /portfolios/:id/holdings/:holdingId` | Un ou plusieurs champs parmi `shares`, `costBasis`, `costBasisCurrency` ; renvoie la position. |
| `DELETE /portfolios/:id/holdings/:holdingId` | `{ok:true}`. |
| `GET /portfolios/:id/allocation` | `allocation` et métadonnées de valorisation. |
| `GET /portfolios/:id/history` | Séries existantes `dates`, `portfolio`, `stocks`, `names` ; `from`, `to`, `currency`, `notices`. |
| `GET /portfolios/:id/dividends` | Tableau de dividendes existant, avec dates, devises et couverture historique/prévisionnelle. |
| `GET /portfolios/:id/contributions` | Collection paginée des versements mensuels ; `currency: "EUR"`. |
| `GET /portfolios/:id/goal` | Objectif avec `currency: "EUR"`, ou `null` s’il n’existe pas. |
| `PUT /portfolios/:id/goal` | Remplace l’objectif ; champs ci-dessous. Renvoie l’objectif (201 à la création, 200 ensuite). |
| `DELETE /portfolios/:id/goal` | `{ok:true}`. |
| `GET /wealth` | Un portefeuille explicitement identifié (actif par défaut), actifs manuels du compte, `summary`, `qualifications` et métadonnées. |
| `GET /wealth/assets` | Collection paginée des actifs manuels. |
| `POST /wealth/assets` | `{name,kind,value,currency}` ; renvoie l’actif, statut 201. |
| `PATCH /wealth/assets/:id` | Un ou plusieurs des mêmes champs ; renvoie l’actif. |
| `DELETE /wealth/assets/:id` | `{ok:true}`. |
| `GET /instruments/search?query=...&assetType=stock` | `{results: InstrumentSearchResult[]}` ; recherche de 2 à 100 caractères ; `assetType=stock` ou `crypto`. |

Les collections acceptent `offset` (défaut 0) et `limit` (défaut 50, maximum 200). L’historique accepte `from` et `to` au format `YYYY-MM-DD`, bornes inclusives, avec les 365 derniers jours par défaut. L’historique et les tableaux calculés renvoient leurs séries complètes pour la période demandée ; les données agrégées du portefeuille/patrimoine ne sont pas tronquées par la pagination des collections.

Les valorisations acceptent `currency` (EUR par défaut, devises Folioma prises en charge) et `dayStartAt` (instant ISO du minuit local pour la performance quotidienne). Le patrimoine accepte aussi `portfolioId`. **Il ne somme jamais plusieurs portefeuilles**, et compte les actifs manuels du compte une seule fois.

Un objectif exige `monthlyContributionStocks` et `monthlyContributionCrypto`, positifs ou nuls. Les champs facultatifs sont `targetAmountStocks`, `targetAmountCrypto`, `targetDate` (date valide), `annualRateOverrideStocks` et `annualRateOverrideCrypto` (pourcentages annuels finis, au moins −100). Les champs facultatifs absents sont effacés lors du remplacement. Les montants sont en EUR. Les actifs manuels acceptent `livret_a`, `ldds`, `lep`, `pel`, `savings`, `cash`, `life_insurance`, `retirement`, `property`, `other` et une valeur positive ou nulle.

`costBasis` est le prix moyen d’achat **par unité**, exprimé dans `costBasisCurrency` (EUR par défaut, GBX également accepté pour les achats). Modifier un prix d’achat déjà exprimé dans une autre devise exige de préciser sa devise. Les ajouts et augmentations de quantité actualisent les versements du mois en EUR, sauf remplacement manuel du versement. Une réduction/suppression de position ne retire pas les versements historiques. Un taux indisponible pour convertir un nouveau versement fait échouer toute l’écriture.

Les résultats reprennent les calculs partagés avec les applications. Respectez `partial`, les valeurs `null`, `notices`, `quoteStatus`, `quoteFetchedAt`, `quoteAsOf`, `ratesStatus` et `ratesUpdatedAt`. Un cours absent conserve la position dans `holdings` et dans les détails d’allocation avec une valeur inconnue. Ne transformez pas une valeur inconnue en zéro. Les anciennes séries historiques portent un avertissement de devise/calcul. Les données du patrimoine sont brutes, avant déduction des dettes, et les actifs manuels doivent être actualisés par l’utilisateur.

### Écritures et reprises

Chaque écriture externe exige `Idempotency-Key`, de 1 à 128 caractères parmi lettres, chiffres, `_`, `.`, `:`, `-`. Utilisez un UUID ou un identifiant propre à l’opération. Réutilisez **le même identifiant avec le même contenu** après une coupure réseau. La réponse et le statut d’une écriture réussie sont conservés 24 heures, par connexion, avec l’écriture et l’activité dans la même transaction. Un autre contenu sous le même identifiant renvoie 409. Passé 24 heures, l’identifiant peut déclencher une nouvelle écriture : vérifiez alors l’état avant de réessayer.

```bash
# FOLIOMA_API_KEY est fournie par votre gestionnaire de secrets.
curl https://VOTRE_INSTANCE/api/v1/portfolios \
  -H "Authorization: Bearer $FOLIOMA_API_KEY"

curl https://VOTRE_INSTANCE/api/v1/portfolios/123/goal \
  -X PUT -H "Authorization: Bearer $FOLIOMA_API_KEY" \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: objectif-2026-09-18-001' \
  -d '{"monthlyContributionStocks":200,"monthlyContributionCrypto":50,"targetDate":"2030-01-01"}'
```

Le client TypeScript `createIntegrationApiClient` de `@folioma/api-client` prend `{baseUrl: "https://VOTRE_INSTANCE/api", apiKey}`. Il fournit les fonctions typées `listPortfolios`, `getPortfolio`, `addHolding`, `setGoal`, `addManualAsset`, etc. Il n’utilise aucun jeton de session applicative et ne réessaie pas automatiquement les écritures. Les contrats partagés sont dans `libs/shared-types/src/integrations.ts`.

La documentation interactive est disponible sur `/api/docs`, dans la catégorie **Intégrations Premium**, et depuis les réglages des trois applications. Elle décrit les paramètres et schémas d’écriture des routes `/v1`.

Erreurs JSON : `{error, issues?}`. Statuts : 400 (entrée/identifiant de reprise invalide), 401 (identifiant expiré/invalide/révoqué), 403 (Premium ou écriture requis), 404 (ressource absente ou d’un autre compte), 409 (dernier portefeuille ou reprise conflictuelle), 429 (limite, avec `Retry-After`), 503 (service/taux indisponible). Limites partagées entre transports : 60 requêtes/minute par identifiant et 120 par compte.

## MCP et OAuth

SDK TypeScript officiel v2, Streamable HTTP sans session, compatibilité stateless des clients 2025. Les connexions en lecture seule reçoivent uniquement les outils de lecture. L’exécution vérifie de nouveau l’identifiant, la permission et le Premium en base, indépendamment des annotations des outils.

`/mcp` accepte `Authorization: Bearer …` avec une clé API Folioma existante ou un jeton OAuth. Les clés portant le préfixe `folioma_` passent par la validation habituelle des clés ; les autres jetons passent par la validation OAuth. Un refus ne déclenche aucun essai avec l’autre méthode. Les métadonnées et challenges OAuth restent disponibles.

Lectures : `list_portfolios`, `get_portfolio`, `list_holdings`, `get_allocation`, `get_history`, `get_dividends`, `get_goal`, `get_contributions`, `get_wealth`, `list_manual_assets`, `search_instruments`. Les lectures propres à un portefeuille exigent `portfolioId`. Leurs autres arguments correspondent aux paramètres REST.

### Présentation et usages du connecteur

Le serveur annonce le titre **Folioma — Suivi de patrimoine**, une description du produit et des instructions pour les bilans patrimoniaux. Chaque description d’outil rappelle aussi le rôle de suivi de patrimoine : un client qui ne transmet que `tools/list` conserve ainsi ce contexte. Les noms techniques, arguments et permissions des outils restent stables.

| Demande de l’utilisateur | Outils et périmètre |
| --- | --- |
| « Où en est mon patrimoine ? » | `get_wealth` : un portefeuille identifié, actif par défaut, et les actifs manuels du compte comptés une seule fois. Total avant déduction des dettes. |
| « Comment mes placements ont-ils évolué cette semaine ? » | `list_portfolios`, puis `get_history` avec `portfolioId`, `from` et `to`. L’historique couvre le portefeuille choisi, pas les actifs manuels. |
| « Fais le point sur mes placements aujourd’hui. » | `get_portfolio` avec le portefeuille choisi et `dayStartAt` au minuit local ; préciser les variations disponibles, leur période et leur couverture. |
| « Mes placements sont-ils concentrés ? » | `get_allocation`, avec ses limites de couverture par actif, secteur, pays et devise. |
| « Où en suis-je de mon objectif d’épargne ? » | `get_goal`, `get_contributions` et la valorisation du portefeuille. Les versements enregistrés ne constituent pas un historique exhaustif des flux bancaires. |
| « Quels dividendes sont annoncés ? » | `get_dividends`, en distinguant les annonces, les données historiques et les prévisions. |

Les outils fournissent des données à la demande. Un bilan quotidien ou hebdomadaire nécessite une routine configurée dans l’application cliente ; la connexion ne crée pas de suivi automatique. Une hausse de valeur ne doit pas être présentée comme une performance nette sans connaître les flux de la période. Les actifs manuels restent déclaratifs et doivent être actualisés par l’utilisateur.

Après déploiement d’une modification des descriptions, vérifier le titre et les descriptions réellement exposés au modèle par le client ou son intermédiaire. Si le catalogue est mis en cache, utiliser la procédure d’actualisation de ce client avant le test. Dans une conversation neuve, demander « À quoi peut me servir ma connexion Folioma ? », puis « Comment mes placements ont-ils évolué ce mois-ci ? ». Vérifier la compréhension du rôle de suivi et les appels effectifs aux outils. La présence des métadonnées côté serveur ne prouve pas qu’un assistant les a reçues ou utilisées.

### Écritures et authentification

Écritures : `create_portfolio`, `rename_portfolio`, `delete_portfolio`, `add_holding`, `update_holding`, `remove_holding`, `set_goal`, `delete_goal`, `create_manual_asset`, `update_manual_asset`, `delete_manual_asset`. Les arguments sont `{requestId,input}`. `requestId` joue le rôle de `Idempotency-Key`. `input` ajoute `portfolioId`/`holdingId`/`assetId` selon l’opération ; les modifications de position/actif utilisent `changes`, et l’objectif utilise `goal`. Résultat structuré : `{result: ...}` ; les erreurs métier renvoient `isError:true`.

OAuth est fourni par `oidc-provider`, avec stockage PostgreSQL, inscription dynamique des clients, validation des redirections, code d’autorisation à usage unique et PKCE S256 obligatoire. Jeton d’accès opaque : 15 minutes. Connexion/autorisation : 30 jours. Les refresh tokens sont renouvelés à chaque utilisation ; leur réutilisation révoque l’autorisation. Les identifiants du stockage OAuth sont hachés, et les consommations de codes/refresh tokens sont atomiques même en concurrence.

Ressource/audience exacte : `INTEGRATIONS_ORIGIN` suivi de `/mcp`. Scopes : `folioma:read` et `folioma:write`. Émetteur : `INTEGRATIONS_ORIGIN` suivi de `/oauth`. Métadonnées : `/.well-known/oauth-protected-resource/mcp`, `/.well-known/oauth-authorization-server/oauth` et `/oauth/.well-known/openid-configuration`. Une métadonnée d’autorisation à la racine sert aussi les anciens clients. Utilisez les endpoints déclarés dans les métadonnées (`/oauth/auth`, `/oauth/token`, `/oauth/reg`, `/oauth/token/revocation`).

Références : [authentification OpenAI](https://developers.openai.com/plugins/build/auth), [oidc-provider](https://github.com/panva/node-oidc-provider), [compatibilité SDK v2](https://ts.sdk.modelcontextprotocol.io/v2/serving/legacy-clients.html).

## Déploiement et validation

Utilisez Node.js 22 et PostgreSQL pour cette livraison (validation locale avec Node.js 22.15). Le SDK MCP exige au minimum Node.js 20.

1. Sauvegardez la base. Avec un compte autorisé à modifier le schéma, appliquez `apps/backend/drizzle/0017_integrations.sql` **avant** le nouveau backend. Ce fichier est répétable et n’accorde aucune permission sur les séquences. Les compteurs durables allouent les identifiants dans la transaction et empêchent leur réutilisation après suppression. Les migrations précédentes doivent déjà être présentes.
2. Ajoutez les variables de `apps/backend/integrations.env.example`. Générez les secrets une fois avec `node scripts/generate-integration-secrets.mjs /chemin/prive/integrations.env`, puis chargez-les dans l’environnement du backend. Ne commitez pas ce fichier et conservez les clés entre redémarrages. Pour une rotation, ajoutez les nouvelles clés avant de retirer les anciennes après expiration des autorisations concernées.
3. Configurez le proxy HTTPS pour `/mcp`, `/oauth/*` et `/.well-known/*`, en conservant `Authorization`, `Origin`, les en-têtes MCP et `Idempotency-Key`. Désactivez le cache et le buffering pour `/mcp`. Le proxy doit remplacer les en-têtes transférés fournis par le client ; Express fait confiance à un seul proxy. `SITE_URL` et `INTEGRATIONS_ORIGIN` doivent être sur le même site HTTPS pour les cookies de consentement. Le `Caddyfile` de `deploy/docker` applique déjà ces règles.
4. Exécutez `npm ci`, `npm run build:libs`, `npm run integrations:check` et `npm run typecheck`, puis construisez backend et web, ou utilisez les images Docker de l’[auto-hébergement](./self-hosting.md). Les compteurs de limite sont gardés en mémoire par un seul processus : il faudra un stockage partagé avant de lancer plusieurs instances de l’API.
5. Sur **un compte de test Premium dédié**, connectez réellement ChatGPT et Claude. Pour chacun : refusez une connexion, acceptez en lecture seule, lisez une position sans cours, reconnectez en écriture, ajoutez/modifiez/supprimez une position et un objectif, vérifiez le changement dans Folioma, révoquez et vérifiez le refus suivant. Vérifiez aussi le renouvellement après 15 minutes et la suspension au downgrade. Consignez date, client/version, URL et résultats, sans identifiant secret ni contenu de portefeuille. Les tests SDK locaux ne constituent pas une validation de ces clients hébergés.
6. Surveillez les événements `[Integrations] request_failed`, `tool_failed`, `cleanup_failed` et `[OAuth] grant_error`/`server_error`. Ils contiennent transport/action, statut et durée quand disponibles, sans jeton ni corps de portefeuille. Les 401 de découverte initiale et les GET MCP 405 peuvent être normaux ; surveillez les augmentations de 401 après connexion, 403 Premium/scope, 429 et erreurs d’écriture 5xx. L’activité utilisateur ne contient que le nom de connexion, l’action et la date. Les reprises expirent après 24 heures ; un nettoyage toutes les 15 minutes retire les lignes expirées et les états OAuth expirés.

Sans les deux secrets OAuth, l’API personnelle et l’accès MCP par clé API restent disponibles ; les réglages continuent de signaler que la connexion OAuth attend sa configuration. Une configuration partielle ou des secrets de cookie trop courts font échouer le démarrage. Le contrôle de déploiement exige la configuration OAuth complète.

Après chaque déploiement, vérifiez `/api/health` (200), les métadonnées OAuth (200) et `/mcp` sans identifiant (401 avec `WWW-Authenticate` indiquant les métadonnées et les scopes).

### Chargement de l’environnement et premier contrôle

Le backend et `npm run integrations:check` chargent `apps/backend/.env`, même depuis la racine du projet ou le backend compilé. Si ce fichier est absent, le chargement conserve le comportement historique avec `.env` dans le répertoire courant. Les variables déjà exportées restent prioritaires. `DOTENV_CONFIG_PATH` permet de sélectionner explicitement un autre fichier, par exemple :

```bash
DOTENV_CONFIG_PATH=/chemin/vers/Folioma/apps/backend/.env npm run integrations:check
```

Ce fichier doit contenir l’environnement complet du backend, notamment `DATABASE_URL` et `JWT_SECRET`, plus `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET` si `BILLING_ENABLED=true`. Des variables définies uniquement dans un gestionnaire de processus (PM2, systemd…) ne sont pas disponibles dans un nouveau terminal. Réutilisez les secrets existants du backend.

Si le contrôle demande `OAUTH_JWKS` et `OAUTH_COOKIE_KEYS`, générez-les une seule fois puis ajoutez-les au fichier du backend :

```bash
node scripts/generate-integration-secrets.mjs /chemin/prive/folioma-oauth.env
printf '\n' >> apps/backend/.env
cat /chemin/prive/folioma-oauth.env >> apps/backend/.env
npm run integrations:check
```

Le générateur refuse d’écraser un fichier existant. Conservez ces secrets entre les déploiements. Le contrôle reste en lecture seule : il vérifie la configuration et la migration, sans appliquer de modification à la base.

### Vérification locale répétable

Créez une base PostgreSQL **jetable** nommée `folioma_test`, accessible sur `127.0.0.1` ou `localhost`, avec un rôle de test pouvant créer les tables et rôles de migration. Ne réutilisez jamais une base contenant des données utilisateur.

```bash
export FOLIOMA_TEST_DATABASE_URL=postgresql://VOTRE_ROLE@127.0.0.1:5432/folioma_test
npm run test:db:prepare -- --reset
npm test
npm run typecheck
npm run build:backend
npm run build:web
npm run test:web
```

Les suites PostgreSQL tournent en série pour éviter que leurs fixtures se suppriment mutuellement. Sans cette variable, elles sont ignorées ; un résultat ainsi obtenu n’est pas une validation du backend. Les tests incluent les clés API et OAuth sur MCP, les deux permissions REST/MCP, l’isolation des comptes, la révocation et l’expiration, le fonctionnement des clés sans fournisseur OAuth, les challenges et métadonnées OAuth, les reprises entre transports et les quotas partagés entre identifiants/transports. Ils couvrent également concurrence/rollback, valorisations partielles et patrimoine, navigateur web et composants/hooks/store React Native. Les tests natifs simulant les adaptateurs ne remplacent pas une vérification sur appareil ou simulateur avant publication mobile.
