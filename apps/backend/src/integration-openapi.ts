import { zodToJsonSchema } from "zod-to-json-schema";
import type { z } from "zod";
import {
  addStockSchema,
  createPortfolioSchema,
  updateStockSchema,
} from "./schemas/portfolio.schema.js";
import {
  manualAssetInputSchema,
  manualAssetPatchSchema,
} from "./schemas/wealth.schema.js";
import { goalInputSchema } from "./services/domain-write.service.js";

const parameter = (
  name: string,
  location: "path" | "query",
  schema: Record<string, unknown>,
  required = false,
) => ({ name, in: location, required, schema });
const id = parameter("id", "path", { type: "string" }, true);
const pagination = [
  parameter("offset", "query", { type: "integer", minimum: 0, default: 0 }),
  parameter("limit", "query", {
    type: "integer",
    minimum: 1,
    maximum: 200,
    default: 50,
  }),
];
const valuation = [
  parameter("currency", "query", { type: "string", default: "EUR" }),
  parameter("dayStartAt", "query", {
    type: "string",
    format: "date-time",
    description: "Minuit local de la journée affichée.",
  }),
];
const errors = {
  400: { description: "Paramètres invalides" },
  401: { description: "Clé invalide, expirée ou révoquée" },
  403: { description: "Premium ou permission requis" },
  404: { description: "Ressource absente ou appartenant à un autre compte" },
  429: {
    description:
      "60 appels/minute par clé, 120 par compte ; consultez Retry-After",
  },
  503: { description: "Service ou taux de change indisponible" },
};
function read(
  summary: string,
  parameters: unknown[] = [],
  description = "Résultat JSON",
) {
  return {
    tags: ["Intégrations Premium"],
    summary,
    security: [{ personalApiKey: [] }],
    parameters,
    responses: { 200: { description }, ...errors },
  };
}
function write(
  summary: string,
  parameters: unknown[] = [],
  schema?: z.ZodType,
) {
  return {
    ...read(summary, parameters),
    description:
      "Lecture et écriture requises. Application immédiate. Réutilisez le même Idempotency-Key seulement pour réessayer la même écriture réussie (conservée 24 h).",
    parameters: [
      ...parameters,
      {
        name: "Idempotency-Key",
        in: "header",
        required: true,
        schema: {
          type: "string",
          minLength: 1,
          maxLength: 128,
          pattern: "^[A-Za-z0-9_.:-]+$",
        },
      },
    ],
    ...(schema
      ? {
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: zodToJsonSchema(schema, {
                  target: "openApi3",
                  $refStrategy: "none",
                }),
              },
            },
          },
        }
      : {}),
    responses: {
      200: {
        description: "Modification effectuée, ou réponse initiale rejouée",
      },
      201: { description: "Création effectuée, ou réponse initiale rejouée" },
      ...errors,
      409: {
        description:
          "Dernier portefeuille, ou identifiant de reprise réutilisé avec un autre contenu",
      },
    },
  };
}
export const integrationPaths: Record<string, unknown> = {
  "/v1/portfolios": {
    get: read(
      "Lister les portefeuilles",
      pagination,
      "{items:[{id,name,isActive,updatedAt}],total,offset,limit}",
    ),
    post: write("Créer un portefeuille", [], createPortfolioSchema),
  },
  "/v1/portfolios/{id}": {
    get: read(
      "Lire un portefeuille et sa valorisation",
      [id, ...valuation],
      "{portfolio,holdings,stocks,allocation,currency,generatedAt,ratesStatus,ratesUpdatedAt}. Les positions sans cours restent dans holdings et allocation ; les montants inconnus sont null.",
    ),
    patch: write("Renommer un portefeuille", [id], createPortfolioSchema),
    delete: write("Supprimer un portefeuille (sauf le dernier)", [id]),
  },
  "/v1/portfolios/{id}/holdings": {
    get: read(
      "Lister les positions, y compris sans cours",
      [id, ...pagination],
      "{items:UserStock[],total,offset,limit}",
    ),
    post: write(
      "Ajouter une position suivie et enregistrer son versement",
      [id],
      addStockSchema,
    ),
  },
  "/v1/portfolios/{id}/holdings/{holdingId}": {
    patch: write(
      "Modifier une position suivie",
      [id, parameter("holdingId", "path", { type: "string" }, true)],
      updateStockSchema,
    ),
    delete: write("Retirer une position suivie", [
      id,
      parameter("holdingId", "path", { type: "string" }, true),
    ]),
  },
  "/v1/portfolios/{id}/allocation": {
    get: read(
      "Lire l’allocation et les limites de couverture",
      [id, ...valuation],
      "{allocation,currency,generatedAt,ratesStatus,ratesUpdatedAt}. Respectez partial, les valeurs null et notices.",
    ),
  },
  "/v1/portfolios/{id}/history": {
    get: read(
      "Lire l’historique (365 derniers jours par défaut)",
      [
        id,
        parameter("from", "query", { type: "string", format: "date" }),
        parameter("to", "query", { type: "string", format: "date" }),
      ],
      "{dates,stocks,portfolio,names,currency:'EUR',from,to,notices}. Les anciens points de calcul peuvent avoir une devise incertaine.",
    ),
  },
  "/v1/portfolios/{id}/dividends": {
    get: read("Lire les dividendes et leur couverture", [id]),
  },
  "/v1/portfolios/{id}/contributions": {
    get: read(
      "Lire les versements mensuels en EUR",
      [id, ...pagination],
      "{items:ContributionRecord[],total,offset,limit,currency:'EUR'}",
    ),
  },
  "/v1/portfolios/{id}/goal": {
    get: read("Lire l’objectif en EUR, ou null", [id]),
    put: write(
      "Remplacer l’objectif (montants EUR, taux annuels en pourcentage)",
      [id],
      goalInputSchema,
    ),
    delete: write("Supprimer l’objectif", [id]),
  },
  "/v1/wealth": {
    get: read(
      "Lire un portefeuille et les actifs manuels, comptés une fois",
      [
        ...valuation,
        parameter("portfolioId", "query", {
          type: "string",
          description: "Portefeuille actif par défaut",
        }),
      ],
      "{portfolio,manualAssets,summary,qualifications,currency,generatedAt,ratesStatus,ratesUpdatedAt}. Valeurs brutes avant déduction des dettes ; respectez summary.partial et notices.",
    ),
  },
  "/v1/wealth/assets": {
    get: read("Lister les actifs manuels du compte", pagination),
    post: write("Ajouter un actif manuel", [], manualAssetInputSchema),
  },
  "/v1/wealth/assets/{id}": {
    patch: write("Modifier un actif manuel", [id], manualAssetPatchSchema),
    delete: write("Supprimer un actif manuel", [id]),
  },
  "/v1/instruments/search": {
    get: read(
      "Rechercher un instrument",
      [
        parameter(
          "query",
          "query",
          { type: "string", minLength: 2, maxLength: 100 },
          true,
        ),
        parameter(
          "assetType",
          "query",
          { type: "string", enum: ["stock", "crypto"] },
          true,
        ),
      ],
      "{results:InstrumentSearchResult[]}. Une panne du fournisseur renvoie 503, pas une liste vide.",
    ),
  },
};
