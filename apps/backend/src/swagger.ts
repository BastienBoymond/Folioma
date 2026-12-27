import type { JsonObject } from "swagger-ui-express";
import { integrationPaths } from "./integration-openapi.js";

export const swaggerDocument: JsonObject = {
  openapi: "3.0.3",
  info: {
    title: "Folioma API",
    version: "1.0.0",
    description: "API de Folioma, application de suivi de patrimoine et de portefeuilles d’investissement : valorisation des placements et actifs renseignés, allocation, historique des portefeuilles et objectifs d’épargne. Folioma n’est pas un courtier ; les écritures modifient les données de suivi, sans passer d’ordre de bourse ni transférer d’argent.",
  },
  servers: [{ url: "/api", description: "API" }],
  components: {
    securitySchemes: {
      personalApiKey: { type: "http", scheme: "bearer", bearerFormat: "folioma_…", description: "Clé personnelle Premium créée dans Compte → API et assistants IA. Les jetons de session ne sont pas acceptés par /v1." },
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
    schemas: {
      InstrumentSearchResult: {
        type: "object", required: ["code", "name", "assetType"],
        properties: {
          code: { type: "string", example: "1rPTTE", description: "Identifiant de la cotation à transmettre lors de l’ajout, distinct du symbole affiché." },
          name: { type: "string", example: "TOTALENERGIES" },
          assetType: { type: "string", enum: ["stock", "crypto"] },
          symbol: { type: "string", example: "TTE" }, isin: { type: "string" }, exchange: { type: "string", example: "Euronext Paris" },
        },
      },
      ManualAssetInput: {
        type: "object", required: ["name", "kind", "value", "currency"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 100, example: "Livret A" },
          kind: { type: "string", enum: ["livret_a", "ldds", "lep", "pel", "savings", "cash", "life_insurance", "retirement", "property", "other"] },
          value: { type: "number", minimum: 0, example: 10000 }, currency: { type: "string", example: "EUR" },
        },
      },
      ManualAsset: {
        allOf: [{ $ref: "#/components/schemas/ManualAssetInput" }, { type: "object", properties: { id: { type: "string", format: "uuid" }, updatedAt: { type: "string", format: "date-time" } } }],
      },
      UserStock: {
        type: "object",
        properties: {
          id: { type: "string" },
          code: { type: "string", example: "1rPAIR" },
          shares: { type: "number", example: 10 },
          costBasis: { type: "number", example: 23.419 },
          costBasisCurrency: { type: "string", example: "USD", description: "Devise du PRU original. EUR pour les données anciennes non renseignées." },
          assetType: { type: "string", enum: ["stock", "crypto"] },
        },
      },
      HistoryData: {
        type: "object",
        properties: {
          dates: { type: "array", items: { type: "string" }, example: ["2026-03-01"] },
          stocks: { type: "object", additionalProperties: { type: "array", items: {} } },
          portfolio: {
            type: "array",
            items: {
              type: "object",
              properties: {
                totalValue: { type: "number" },
                totalCost: { type: "number" },
                calculationVersion: { type: "integer", example: 2, description: "Version 2 : montants monétaires en EUR." },
                gainLossPercent: { type: "number" },
              },
            },
          },
          names: { type: "object", additionalProperties: { type: "string" } },
        },
      },
    },
  },
  paths: {
    "/contribution-plans/{id}": {
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 }, description: "Identifiant du portefeuille possédé par le compte." }],
      get: {
        tags: ["Analyse Premium"], summary: "Charger les positions valorisées et les objectifs d’un prochain versement", security: [{ bearerAuth: [] }],
        description: "Premium relu en base, portefeuille vérifié, Cache-Control private/no-store. Toutes les positions du portefeuille sont présentes, même sans cours. Prix convertis en EUR ; valeurs absentes nulles et dates conservées. Aucun ordre exécuté.",
        responses: { "200": { description: "ContributionPlanContext : portfolioName, positions (key, code, name, assetType, shares, priceEur nullable, quoteDate nullable, stale), settings nullable et notices." }, "401": { description: "Session requise" }, "403": { description: "Premium requis" }, "404": { description: "Portefeuille introuvable ou non possédé" }, "429": { description: "60 demandes par minute et par compte au maximum" } },
      },
      put: {
        tags: ["Analyse Premium"], summary: "Enregistrer le budget et la répartition cible", security: [{ bearerAuth: [] }],
        description: "Le budget est en EUR, positif et exprimé au centime, au plus 1 milliard. Chaque position groupée par assetType:code doit avoir une cible entre 0 et 100 % (2 décimales), pour un total de 100 %. Aucun achat ni versement réalisé n’est enregistré.",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", additionalProperties: false, required: ["budget", "fractionalShares", "targets"], properties: {
          budget: { type: "number", minimum: 0, exclusiveMinimum: true, maximum: 1000000000 }, fractionalShares: { type: "boolean" },
          targets: { type: "array", minItems: 1, maxItems: 500, items: { type: "object", additionalProperties: false, required: ["key", "percent"], properties: { key: { type: "string" }, percent: { type: "number", minimum: 0, maximum: 100 } } } },
        } } } } },
        responses: { "200": { description: "ContributionPlanSettings enregistré : budget, fractionalShares, targets." }, "400": { description: "Paramètres invalides ou placements modifiés" }, "401": { description: "Session requise" }, "403": { description: "Premium requis" }, "404": { description: "Portefeuille introuvable ou non possédé" }, "429": { description: "Limite de demandes" } },
      },
    },
    "/etf-compositions": {
      post: {
        tags: ["Analyse Premium"], summary: "Compositions des ETF et estimations facultatives", security: [{ bearerAuth: [] }],
        description: "Abonnement Premium vérifié en base. 60 demandes par minute et par compte. Sans includeEstimates, seules les compositions publiées sont renvoyées. Avec cette option, les ETF explicitement référencés peuvent utiliser la composition d’un ETF suivant le même indice, signalée par estimate. Les ETF non couverts ou en erreur restent présents avec leur statut. Les indices synthétiques ne sont jamais remplacés par le panier physique du fonds.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object", required: ["isins"], additionalProperties: false,
                properties: { isins: { type: "array", maxItems: 50, items: { type: "string", pattern: "^[A-Z]{2}[A-Z0-9]{9}[0-9]$" } }, includeEstimates: { type: "boolean", default: false } },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Pondérations exprimées en fractions du fonds ou de l’indice, sans renormalisation. Dates de composition et de collecte distinctes.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    compositions: {
                      type: "array",
                      items: {
                        type: "object", required: ["isin", "status", "asOf", "fetchedAt", "source", "holdings", "otherWeight"],
                        properties: {
                          isin: { type: "string" }, status: { type: "string", enum: ["available", "stale", "unavailable", "unsupported"] },
                          asOf: { type: "string", format: "date", nullable: true }, fetchedAt: { type: "string", format: "date-time", nullable: true }, otherWeight: { type: "number" },
                          estimate: { type: "object", description: "Présent uniquement pour une estimation. source, asOf et fetchedAt décrivent l’ETF de référence ; isin reste l’ETF demandé.", required: ["referenceIsin", "referenceName", "benchmark"], properties: { referenceIsin: { type: "string" }, referenceName: { type: "string" }, benchmark: { type: "string", enum: ["MSCI WORLD", "S&P 500", "NASDAQ 100"] } } },
                          estimateUnavailable: { type: "boolean", description: "Référence indisponible : retour à la composition publiée, éventuellement partielle ou indisponible." },
                          source: { type: "object", nullable: true, properties: { name: { type: "string" }, url: { type: "string", format: "uri" }, detailsUrl: { type: "string", format: "uri", description: "Export daté de l’émetteur utilisé pour les ISIN et les pondérations détaillées, lorsqu’il a été recoupé avec le document de composition." }, basis: { type: "string", enum: ["fund", "index"] }, cadence: { type: "string", enum: ["daily", "monthly"] } } },
                          holdings: { type: "array", items: { type: "object", properties: { companyId: { type: "string" }, name: { type: "string" }, weight: { type: "number", minimum: 0, maximum: 1 }, identity: { type: "string", enum: ["verified", "unresolved"] } } } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { description: "Liste d’ISIN invalide" }, "401": { description: "Session requise" }, "403": { description: "Abonnement Premium requis" }, "429": { description: "Limite de demandes dépassée" },
        },
      },
    },
    ...integrationPaths,
    "/instruments/search": {
      get: {
        tags: ["Instruments"], summary: "Rechercher un actif par nom, ISIN ou symbole", security: [{ bearerAuth: [] }],
        parameters: [
          { name: "query", in: "query", required: true, schema: { type: "string", minLength: 2, maxLength: 100 } },
          { name: "assetType", in: "query", required: true, schema: { type: "string", enum: ["stock", "crypto"] } },
        ],
        responses: {
          200: { description: "Jusqu’à 20 cotations distinctes. Une liste vide indique une recherche réussie sans résultat.", content: { "application/json": { schema: { type: "object", required: ["results"], properties: { results: { type: "array", items: { $ref: "#/components/schemas/InstrumentSearchResult" } } } } } } },
          400: { description: "Paramètres invalides" }, 401: { description: "Authentification requise" },
          429: { description: "Limite de 60 recherches par minute et par utilisateur" },
          503: { description: "Recherche indisponible ; la saisie manuelle reste possible" },
        },
      },
    },
    "/wealth": {
      get: {
        tags: ["Patrimoine"], summary: "Tous les portefeuilles et actifs manuels du compte", security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Données du patrimoine", content: { "application/json": { schema: { type: "object", properties: {
          portfolios: { type: "array", items: { type: "object", properties: { id: { type: "string" }, name: { type: "string" }, stocks: { type: "array", items: { $ref: "#/components/schemas/UserStock" } } } } },
          manualAssets: { type: "array", items: { $ref: "#/components/schemas/ManualAsset" } },
        } } } } }, 401: { description: "Authentification requise" } },
      },
    },
    "/wealth/assets": {
      post: {
        tags: ["Patrimoine"], summary: "Ajouter un actif manuel", security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/ManualAssetInput" } } } },
        responses: { 201: { description: "Actif créé", content: { "application/json": { schema: { $ref: "#/components/schemas/ManualAsset" } } } }, 400: { description: "Données invalides" } },
      },
    },
    "/wealth/assets/{id}": {
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      patch: {
        tags: ["Patrimoine"], summary: "Modifier un actif appartenant au compte", security: [{ bearerAuth: [] }],
        requestBody: { required: true, description: "Au moins un champ éditable : name, kind, value ou currency.", content: { "application/json": { schema: { type: "object", properties: {
          name: { type: "string" }, kind: { type: "string" }, value: { type: "number", minimum: 0 }, currency: { type: "string" },
        } } } } },
        responses: { 200: { description: "Actif actualisé", content: { "application/json": { schema: { $ref: "#/components/schemas/ManualAsset" } } } }, 404: { description: "Actif introuvable" } },
      },
      delete: {
        tags: ["Patrimoine"], summary: "Supprimer un actif appartenant au compte", security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Actif supprimé" }, 404: { description: "Actif introuvable" } },
      },
    },
    "/dividends/dashboard/{portfolioId}": {
      get: {
        tags: ["Dividendes"],
        summary: "Revenus de dividendes sur six années, aux quantités actuelles",
        description: "Historique, annonces et prévisions dans leur devise source. Regroupement par date de détachement. La couverture distingue les données complètes, partielles et indisponibles.",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "portfolioId", in: "path", required: true, schema: { type: "integer" } }],
        responses: {
          200: { description: "Tableau de bord", content: { "application/json": { schema: {
            type: "object", required: ["asOf", "currentYear", "years", "entries", "coverage"],
            properties: {
              asOf: { type: "string", format: "date" }, currentYear: { type: "integer" },
              years: { type: "array", items: { type: "integer" }, minItems: 6, maxItems: 6 },
              entries: { type: "array", items: { type: "object", properties: {
                code: { type: "string" }, name: { type: "string" }, exDate: { type: "string", format: "date" },
                payDate: { type: "string", format: "date", nullable: true }, currency: { type: "string" },
                amountPerShare: { type: "number" }, shares: { type: "number" }, totalAmount: { type: "number" },
                status: { type: "string", enum: ["historical", "announced", "forecast"] },
              } } },
              coverage: { type: "array", items: { type: "object", properties: {
                code: { type: "string" }, name: { type: "string" },
                status: { type: "string", enum: ["complete", "partial", "unavailable"] },
                fromDate: { type: "string", format: "date", nullable: true }, throughDate: { type: "string", format: "date", nullable: true },
                updatedAt: { type: "string", format: "date-time", nullable: true }, forecastSupported: { type: "boolean" },
                announcementsAvailable: { type: "boolean" },
              } } },
            },
          } } } },
          401: { description: "Authentification requise" }, 404: { description: "Portefeuille absent ou non autorisé" },
        },
      },
    },
    // ── Health ──
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Health check",
        responses: { 200: { description: "OK", content: { "application/json": { schema: { type: "object", properties: { status: { type: "string" } } } } } } },
      },
    },

    // ── Auth ──
    "/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Créer un compte",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email", example: "test@test.com" },
                  password: { type: "string", minLength: 8, example: "12345678" },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Compte créé, retourne accessToken + refreshToken + user" },
          409: { description: "Email déjà utilisé" },
          429: { description: "Trop de tentatives" },
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Se connecter",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email", example: "test@test.com" },
                  password: { type: "string", example: "12345678" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "accessToken + refreshToken + user" },
          401: { description: "Identifiants incorrects" },
          429: { description: "Trop de tentatives" },
        },
      },
    },
    "/auth/google": {
      post: {
        tags: ["Auth"],
        summary: "Connexion Google OAuth",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["idToken"],
                properties: {
                  idToken: { type: "string" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "JWT + user" } },
      },
    },
    "/auth/refresh": {
      post: {
        tags: ["Auth"],
        summary: "Rafraîchir le token d'accès",
        description:
          "Envoie le refreshToken pour obtenir un nouveau accessToken (15min) et un nouveau refreshToken. " +
          "Le client doit appeler cet endpoint avant que l'accessToken expire pour garder la session active. " +
          "Le refreshToken est valide 30 jours.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["refreshToken"],
                properties: {
                  refreshToken: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Nouveau accessToken + refreshToken" },
          401: { description: "Refresh token invalide" },
        },
      },
    },
    "/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Se déconnecter",
        description: "Invalide le refreshToken côté serveur.",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Déconnecté" } },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Profil utilisateur courant",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "User profile" } },
      },
    },

    // ── Portfolios ──
    "/portfolios": {
      get: {
        tags: ["Portfolios"],
        summary: "Lister les portefeuilles",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Liste des portefeuilles" } },
      },
      post: {
        tags: ["Portfolios"],
        summary: "Créer un portefeuille (premium pour le 2e+)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name"],
                properties: { name: { type: "string", example: "Mon Portfolio" } },
              },
            },
          },
        },
        responses: {
          201: { description: "Portefeuille créé" },
          403: { description: "Premium requis pour plusieurs portefeuilles" },
        },
      },
    },
    "/portfolios/{id}": {
      patch: {
        tags: ["Portfolios"],
        summary: "Renommer un portefeuille",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name"],
                properties: { name: { type: "string" } },
              },
            },
          },
        },
        responses: { 200: { description: "Portefeuille renommé" } },
      },
      delete: {
        tags: ["Portfolios"],
        summary: "Supprimer un portefeuille + historique",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Supprimé" } },
      },
    },
    "/portfolios/{id}/active": {
      put: {
        tags: ["Portfolios"],
        summary: "Définir le portefeuille actif",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Portefeuille activé" } },
      },
    },
    "/portfolios/{id}/stocks": {
      get: {
        tags: ["Portfolios"],
        summary: "Lister les actions d'un portefeuille",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Liste des actions" } },
      },
      post: {
        tags: ["Portfolios"],
        summary: "Ajouter une action",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["code", "shares", "costBasis"],
                properties: {
                  code: { type: "string", example: "1rPAIR" },
                  shares: { type: "number", example: 10 },
                  costBasis: { type: "number", example: 23.419 },
          costBasisCurrency: { type: "string", example: "USD", description: "Devise du PRU original. EUR pour les données anciennes non renseignées." },
                  assetType: { type: "string", enum: ["stock", "crypto"] },
                },
              },
            },
          },
        },
        responses: { 201: { description: "Action ajoutée" } },
      },
    },
    "/portfolios/{id}/stocks/{stockId}": {
      patch: {
        tags: ["Portfolios"],
        summary: "Modifier une action (shares/costBasis)",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          { name: "stockId", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  shares: { type: "number", example: 15 },
                  costBasis: { type: "number", example: 23.419 },
                  costBasisCurrency: { type: "string", example: "USD" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Action modifiée" } },
      },
      delete: {
        tags: ["Portfolios"],
        summary: "Supprimer une action",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          { name: "stockId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { 200: { description: "Action supprimée" } },
      },
    },

    // ── History ──
    "/history/{portfolioId}": {
      get: {
        tags: ["History"],
        summary: "Récupérer l'historique d'un portefeuille",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "portfolioId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "HistoryData" } },
      },
    },
    "/history/{portfolioId}/snapshot": {
      post: {
        tags: ["History"],
        summary: "Déclencher un snapshot manuel",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "portfolioId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Snapshot créé" } },
      },
    },

    // ── Quotes ──
    "/quotes": {
      post: {
        tags: ["Quotes"],
        summary: "Récupérer les cotations en temps réel",
        description: "Le champ daily mesure la variation depuis dayStartAt. Les champs change conservent la variation de séance du fournisseur. Une référence manquante rend daily indisponible sans supprimer le cours actuel.",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["stocks"],
                properties: {
                  stocks: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        code: { type: "string", example: "1rPAIR" },
                        assetType: { type: "string", enum: ["stock", "crypto"] },
                      },
                    },
                  },
                  dayStartAt: {
                    type: "string", format: "date-time",
                    description: "Minuit sur l’appareil, exprimé en UTC. Facultatif : minuit UTC par défaut. Instant passé, à la minute, datant de moins de 26 heures.",
                  },
                },
              },
              example: { stocks: [{ code: "1rPAIR" }, { code: "BTC", assetType: "crypto" }] },
            },
          },
        },
        responses: {
          200: { description: "Cotations ordonnées ; quotedAt date l’observation, fetchedAt date la récupération. daily contient dayStartAt, referencePrice, referenceAt, status (available/unavailable), value et percent (null si indisponibles)." },
          400: { description: "Requête ou début de journée invalide" },
        },
      },
    },

    "/share/{token}": {
      get: {
        tags: ["Quotes"],
        summary: "Consulter un portefeuille partagé",
        description: "Accès public. Les performances journalières utilisent le minuit du visiteur ; UTC si dayStartAt est omis.",
        security: [],
        parameters: [
          { name: "token", in: "path", required: true, schema: { type: "string" } },
          { name: "dayStartAt", in: "query", schema: { type: "string", format: "date-time" }, description: "Minuit local du visiteur, exprimé en UTC ; mêmes règles que POST /quotes." },
        ],
        responses: {
          200: { description: "Nom, positions, cours enrichis et historique du portefeuille partagé" },
          400: { description: "Début de journée invalide" },
          404: { description: "Partage introuvable" },
          410: { description: "Partage expiré" },
        },
      },
    },

    // ── Stripe ──
    "/stripe/create-checkout": {
      post: {
        tags: ["Stripe"],
        summary: "Créer une session Stripe Checkout",
        description:
          "Crée une session de paiement Stripe pour souscrire à l'abonnement premium. " +
          "Si l'utilisateur n'a pas encore de compte Stripe (stripeCustomerId), un customer Stripe est automatiquement créé. " +
          "Retourne une URL de redirection vers la page de paiement Stripe. " +
          "Après le paiement, Stripe envoie un webhook `checkout.session.completed` qui passe le tier de l'utilisateur à `paid`. " +
          "L'abonnement premium débloque la création de plusieurs portefeuilles.",
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: "Session créée",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    sessionUrl: { type: "string", format: "uri", example: "https://checkout.stripe.com/c/pay/cs_test_..." },
                  },
                },
              },
            },
          },
          500: { description: "STRIPE_PRICE_ID non configuré" },
        },
      },
    },
    "/stripe/webhook": {
      post: {
        tags: ["Stripe"],
        summary: "Webhook Stripe (appelé par Stripe, pas par le client)",
        description:
          "Endpoint appelé automatiquement par Stripe pour notifier des événements de paiement. " +
          "Le body doit être brut (raw) et le header `stripe-signature` est vérifié avec STRIPE_WEBHOOK_SECRET. " +
          "Événements gérés :\n" +
          "- `checkout.session.completed` → l'utilisateur passe en tier `paid`\n" +
          "- `customer.subscription.updated` → mise à jour du statut (si `canceled` ou `past_due`, retour en `free`)\n" +
          "- `customer.subscription.deleted` → retour en tier `free`\n\n" +
          "Pour tester en local : `stripe listen --forward-to localhost:3000/api/stripe/webhook`",
        parameters: [
          { name: "stripe-signature", in: "header", required: true, schema: { type: "string" }, description: "Signature Stripe pour vérification" },
        ],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object" } } },
        },
        responses: {
          200: { description: "Événement traité", content: { "application/json": { schema: { type: "object", properties: { received: { type: "boolean" } } } } } },
          400: { description: "Signature invalide ou erreur de traitement" },
        },
      },
    },
    "/stripe/subscription": {
      get: {
        tags: ["Stripe"],
        summary: "Statut de l'abonnement",
        description:
          "Retourne le tier actuel de l'utilisateur (`free` ou `paid`) et le statut de l'abonnement Stripe " +
          "(`active`, `canceled`, `past_due`, `trialing`, etc.). " +
          "Utile pour le client (web/mobile) pour afficher l'état de l'abonnement et conditionner l'accès aux fonctionnalités premium.",
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: "Statut de l'abonnement",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    tier: { type: "string", enum: ["free", "paid"], example: "free" },
                    stripeSubscriptionStatus: { type: "string", nullable: true, example: null },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/stripe/create-portal": {
      post: {
        tags: ["Stripe"],
        summary: "Créer une session portail Stripe",
        description:
          "Crée une session vers le portail client Stripe où l'utilisateur peut gérer son abonnement : " +
          "changer de moyen de paiement, consulter ses factures, ou annuler son abonnement. " +
          "Nécessite que l'utilisateur ait déjà un stripeCustomerId (créé lors du premier checkout). " +
          "Retourne une URL de redirection vers le portail Stripe.",
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: "Session portail créée",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    portalUrl: { type: "string", format: "uri", example: "https://billing.stripe.com/p/session/..." },
                  },
                },
              },
            },
          },
          400: { description: "Pas de compte Stripe associé à cet utilisateur" },
        },
      },
    },

    // ── Sync ──
    "/sync/upload": {
      post: {
        tags: ["Sync"],
        summary: "Uploader les données locales vers le serveur",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "strategy", in: "query", schema: { type: "string", enum: ["replace", "merge"], default: "replace" } },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["portfolios"],
                properties: {
                  portfolios: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        name: { type: "string" },
                        isActive: { type: "boolean" },
                        stocks: { type: "array", items: { $ref: "#/components/schemas/UserStock" } },
                      },
                    },
                  },
                  history: { type: "object", additionalProperties: { $ref: "#/components/schemas/HistoryData" } },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Upload réussi" } },
      },
    },
    "/sync/download": {
      get: {
        tags: ["Sync"],
        summary: "Télécharger toutes les données utilisateur",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Portfolios + history" } },
      },
    },
  },
};
