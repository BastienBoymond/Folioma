# Folioma Backend

Pour l’API Premium `/api/v1`, le serveur MCP, OAuth, les migrations et la validation de déploiement, consultez [API et assistants IA](../../docs/integrations.md). Le backend actuel utilise PostgreSQL ; les instructions MongoDB historiques ci-dessous ne concernent pas ces fonctionnalités.

API Express.js + MongoDB pour la gestion des portefeuilles, l'historique quotidien et les abonnements Stripe.

## Prérequis

- Node.js 22 (version utilisée pour valider les intégrations MCP/OAuth)
- Docker (pour MongoDB)

## Lancement

### 1. MongoDB

```bash
cd apps/backend
docker compose up -d
```

MongoDB sera accessible sur `localhost:27017` avec les credentials définis dans `.env`.

### 2. Configuration

```bash
cp .env.example .env
```

Edite `.env` avec tes valeurs. Pour le dev, seuls ces champs sont obligatoires :

| Variable | Description | Exemple dev |
|----------|-------------|-------------|
| `MONGO_URI` | URI de connexion MongoDB | `mongodb://folioma:changeme-in-production@localhost:27017/folioma?authSource=admin` |
| `JWT_SECRET` | Secret pour les tokens JWT (min 16 chars) | `dev-secret-12345678` |
| `STRIPE_SECRET_KEY` | Clé secrète Stripe (ou placeholder) | `sk_test_placeholder` |
| `STRIPE_WEBHOOK_SECRET` | Secret webhook Stripe (ou placeholder) | `whsec_placeholder` |

Les routes Stripe ne fonctionneront pas avec des placeholders, mais tout le reste (auth, portfolios, quotes, history, sync) marchera.

### 3. Installer les dépendances

Depuis la racine du monorepo :

```bash
npm install
```

### 4. Lancer le serveur

```bash
cd apps/backend
npm run dev
```

Le serveur démarre sur `http://localhost:3000`.

## Tester l'API

### Swagger UI

Ouvre **http://localhost:3000/api/docs** dans ton navigateur.

1. Commence par `POST /auth/register` pour créer un compte
2. Copie le `token` retourné
3. Clique **Authorize** (cadenas en haut), colle le token
4. Tous les endpoints authentifiés sont maintenant utilisables

### Health check

```bash
curl http://localhost:3000/api/health
```

## MongoDB Compass

Pour visualiser les données, connecte-toi avec :

```
mongodb://folioma:changeme-in-production@localhost:27017/folioma?authSource=admin
```

> Le warning `hostInfo requires authentication` est un bug cosmétique de Compass avec MongoDB 7+ en Docker, la connexion fonctionne quand même.

## Endpoints

| Catégorie | Prefix | Description |
|-----------|--------|-------------|
| Auth | `/api/auth` | Register, login, Google OAuth |
| Portfolios | `/api/portfolios` | CRUD portefeuilles + actions |
| History | `/api/history` | Historique + snapshots manuels |
| Quotes | `/api/quotes` | Cotations temps réel (Boursorama + Binance) |
| Instruments | `/api/instruments/search` | Recherche authentifiée par nom, ISIN ou symbole ; voir [le contrat et le déploiement web](../../docs/portfolio-management.md) |
| Stripe | `/api/stripe` | Checkout, webhooks, abonnements |
| Sync | `/api/sync` | Upload/download données locales |

## Tiers

| | Free | Premium |
|---|---|---|
| Portefeuilles | 1 | Illimité |
| Treemap | Oui | Oui |
| Historique | Oui | Oui |
| Cotations temps réel | Oui | Oui |

## Crawler quotidien

Un job `node-cron` tourne à **minuit (heure de Paris)** tous les jours :

1. Collecte tous les codes uniques de tous les utilisateurs
2. Fetch chaque code une seule fois (Boursorama pour les actions, Binance pour les crypto)
3. Calcule un snapshot par portefeuille utilisateur
4. Stocke dans la collection `histories`

## Commandes Docker utiles

```bash
# Démarrer MongoDB
docker compose up -d

# Arrêter MongoDB
docker compose down

# Reset complet (supprime les données)
docker compose down -v
docker compose up -d

# Voir les logs
docker logs folioma-mongo
```

## Tableau de bord des dividendes

Voir [le contrat API, les calculs et l’ordre de déploiement](../../docs/dividend-dashboard.md).
La migration `0014_dividend_dashboard.sql` doit précéder le déploiement du backend.

## Performance du jour

`POST /api/quotes` accepte `dayStartAt` dans le JSON ; `GET /api/share/:token` l’accepte en paramètre de requête. Les clients transmettent leur minuit local en UTC. En l’absence de ce champ, le serveur utilise minuit UTC.

Voir [le calcul depuis minuit, les données manquantes et le déploiement](../../docs/daily-performance.md). Ce changement ne nécessite ni migration supplémentaire ni recalcul de l’historique.
