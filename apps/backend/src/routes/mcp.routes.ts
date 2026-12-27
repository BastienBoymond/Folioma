import { Router } from "express";
import {
  createMcpHandler,
  fromJsonSchema,
  McpServer,
  type JsonSchemaType,
} from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { config } from "../config.js";
import {
  externalMutation,
  recheckIntegrationPermission,
  type IntegrationPrincipal,
} from "../services/integration-access.service.js";
import {
  mutationSchemas,
  type MutationAction,
} from "../services/domain-write.service.js";
import {
  instrumentQuerySchema,
  readIntegration,
  readQuerySchema,
  portfolioReadQuerySchema,
  searchIntegrationInstruments,
  type ReadAction,
} from "../services/integration-read.service.js";
import {
  READ_SCOPE,
  WRITE_SCOPE,
} from "../services/integration-oauth.service.js";

export function buildIntegrationMcpServer(principal: IntegrationPrincipal) {
  const server = new McpServer(
    {
      name: "folioma",
      title: "Folioma — Suivi de patrimoine",
      version: "1.0.0",
      websiteUrl: "https://github.com/BastienBoymond/Folioma",
      description:
        "Application de suivi de patrimoine : placements, épargne, immobilier, allocation, historique des portefeuilles et objectifs. Folioma n’est pas un courtier et ne passe aucun ordre de bourse.",
    },
    {
      instructions: [
        "Folioma est une application de suivi de patrimoine et de portefeuilles d’investissement. Les positions et actifs renseignés ou importés servent à suivre leur valeur, leur répartition et les objectifs d’épargne ; ils ne constituent pas un accès direct à une banque ou à un courtier.",
        "Utiliser les outils de lecture pour les demandes de bilan patrimonial, de suivi quotidien ou hebdomadaire, d’évolution des placements, d’allocation, de dividendes ou de progression vers un objectif.",
        "list_portfolios fournit les identifiants des portefeuilles de suivi. get_wealth valorise un seul portefeuille (actif par défaut) avec les actifs manuels du compte comptés une seule fois ; nommer ce périmètre et ne pas additionner plusieurs résultats get_wealth.",
        "Pour comparer une période, utiliser get_history avec from et to sur le portefeuille choisi. Cet historique ne couvre pas les actifs manuels. Pour la variation du jour, get_portfolio accepte dayStartAt correspondant au minuit local de l’utilisateur. Distinguer variation de valeur, versements enregistrés et performance ; les données ne constituent pas un historique exhaustif des flux.",
        "get_allocation aide à analyser la répartition et la concentration ; get_dividends distingue historique, annonces et prévisions ; get_goal et get_contributions permettent de suivre l’effort d’épargne enregistré.",
        "Les outils répondent à la demande. Un bilan récurrent doit être planifié dans l’application cliente ; connecter Folioma ne crée pas automatiquement de routine ni d’alerte.",
        "Respecter les montants, devises, dates, valeurs inconnues, informations de valorisation partielle et de cours anciens. Les actifs manuels doivent être actualisés par l’utilisateur.",
        "Folioma n’est pas un courtier. Les écritures modifient uniquement les données de suivi, sans passer d’ordre de bourse ni transférer d’argent. Utiliser le même requestId pour réessayer une écriture identique, et un nouvel identifiant pour une nouvelle action.",
      ].join("\n"),
    },
  );
  const register = (
    name: string,
    description: string,
    schema: z.ZodType,
    write: boolean,
    callback: (input: unknown) => Promise<unknown>,
  ) => {
    server.registerTool(
      name,
      {
        // Keep the product role visible to clients that only forward tools/list.
        description: `Folioma — suivi de patrimoine. ${description}`,
        inputSchema: fromJsonSchema(
          zodToJsonSchema(schema, { $refStrategy: "none" }) as JsonSchemaType,
        ),
        annotations: {
          readOnlyHint: !write,
          destructiveHint: write,
          idempotentHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: [
            {
              type: "oauth2",
              scopes: write ? [READ_SCOPE, WRITE_SCOPE] : [READ_SCOPE],
            },
          ],
        },
      },
      async (input) => {
        try {
          await recheckIntegrationPermission(principal, write);
          const result = await callback(input);
          const output: Record<string, unknown> = JSON.parse(
            JSON.stringify({ result }),
          );
          return {
            content: [{ type: "text" as const, text: JSON.stringify(output) }],
            structuredContent: output,
          };
        } catch (error) {
          const status =
            error instanceof z.ZodError
              ? 400
              : error &&
                  typeof error === "object" &&
                  "status" in error &&
                  typeof error.status === "number"
                ? error.status
                : 500;
          console.warn("[Integrations] tool_failed", { action: name, status });
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text:
                  error instanceof z.ZodError
                    ? "Paramètres invalides."
                    : status < 500 && error instanceof Error
                      ? error.message
                      : "Service temporairement indisponible.",
              },
            ],
          };
        }
      },
    );
  };
  const reads: [string, ReadAction, string][] = [
    [
      "list_portfolios",
      "portfolios",
      "Lister les portefeuilles de suivi et leurs identifiants pour choisir les placements à analyser. Ces portefeuilles regroupent les positions renseignées dans Folioma, sans ouvrir de compte chez un courtier. Résultat paginé.",
    ],
    [
      "get_portfolio",
      "portfolio",
      "Faire le point sur les placements suivis : positions, cours disponibles, valorisation et allocation d’un portefeuille. Pour un bilan quotidien, dayStartAt précise le minuit local de l’utilisateur ; respecter la disponibilité des variations retournées.",
    ],
    [
      "list_holdings",
      "holdings",
      "Consulter les quantités et prix moyens d’achat enregistrés dans le portefeuille de suivi, y compris les positions sans cotation. Utiliser get_portfolio pour leur valorisation actuelle.",
    ],
    [
      "get_allocation",
      "allocation",
      "Analyser la répartition et la concentration des placements suivis par actif, secteur, pays et devise. Utiliser pour un bilan de diversification et respecter les limites de couverture.",
    ],
    [
      "get_history",
      "history",
      "Comprendre comment un portefeuille suivi a évolué entre from et to, pour un bilan quotidien, hebdomadaire ou mensuel ; un an par défaut. L’historique porte sur le portefeuille, pas les actifs manuels. Respecter les anciennes versions de calcul et ne pas assimiler toute hausse de valeur à un gain : les flux ne sont pas exhaustifs.",
    ],
    [
      "get_dividends",
      "dividends",
      "Faire le point sur les dividendes des positions suivies et les échéances disponibles pour un bilan de revenus. Distinguer historique, annonces et prévisions ; une prévision n’est pas un paiement confirmé.",
    ],
    [
      "get_goal",
      "goal",
      "Consulter l’objectif d’épargne du portefeuille : montants cibles, échéance et effort mensuel prévu. À rapprocher de la valorisation et des versements enregistrés pour suivre sa progression ; aucun investissement automatique n’est déclenché.",
    ],
    [
      "get_contributions",
      "contributions",
      "Suivre l’effort d’épargne à partir des versements mensuels enregistrés dans Folioma, à comparer à get_goal. Ces données de suivi ne constituent pas un relevé bancaire ni un historique exhaustif des flux.",
    ],
    [
      "get_wealth",
      "wealth",
      "Faire un bilan du patrimoine suivi : valoriser un seul portefeuille (actif par défaut) avec les actifs manuels du compte, comptés une seule fois — épargne, liquidités, assurance-vie, retraite, immobilier et autres actifs. Total avant déduction des dettes ; préciser le portefeuille inclus et les valorisations partielles. Les actifs manuels sont déclaratifs, sans historique patrimonial global.",
    ],
    [
      "list_manual_assets",
      "assets",
      "Consulter l’épargne, les liquidités, l’assurance-vie, la retraite, l’immobilier et les autres actifs renseignés manuellement pour le suivi du patrimoine. Valeurs déclaratives à actualiser par l’utilisateur, sans synchronisation bancaire. Résultat paginé.",
    ],
  ];
  for (const [name, action, description] of reads)
    register(
      name,
      description,
      ["portfolios", "wealth", "assets"].includes(action)
        ? readQuerySchema
        : portfolioReadQuerySchema,
      false,
      (input) => readIntegration(principal.userId, action, input),
    );
  register(
    "search_instruments",
    "Identifier un instrument par nom, symbole ou ISIN pour retrouver ou enregistrer une position dans le suivi. Utiliser le code retourné pour ajouter cette position ; la recherche ne permet pas de passer un ordre de bourse.",
    instrumentQuerySchema,
    false,
    searchIntegrationInstruments,
  );
  if (principal.permission === "read_write") {
    const descriptions: Partial<Record<MutationAction, string>> = {
      create_portfolio:
        "Créer un portefeuille de suivi pour organiser les placements renseignés dans Folioma ; cela n’ouvre aucun compte bancaire ou de courtage.",
      rename_portfolio: "Renommer un portefeuille de suivi dans Folioma.",
      delete_portfolio:
        "Supprimer un portefeuille de suivi et son historique dans Folioma ; le dernier portefeuille est conservé. Cela ne clôture aucun compte chez un courtier.",
      add_holding:
        "Enregistrer une position détenue par l’utilisateur dans son portefeuille de suivi, sans acheter de titre. costBasis est le prix moyen d’achat par unité dans costBasisCurrency, pas un prix de marché.",
      update_holding:
        "Corriger la quantité ou le prix moyen d’achat enregistré d’une position suivie, sans modifier les avoirs chez le courtier.",
      remove_holding:
        "Retirer une position du suivi Folioma, sans vendre les titres détenus.",
      set_goal:
        "Enregistrer l’objectif d’épargne du portefeuille ; montants en EUR et taux annuels en pourcentage. Il sert au suivi et à la simulation, sans programmer de versement ni d’achat.",
      delete_goal: "Supprimer l’objectif d’épargne du suivi Folioma.",
      create_manual_asset:
        "Enregistrer un actif manuel dans le suivi du patrimoine : épargne, liquidités, assurance-vie, retraite, immobilier ou autre actif. Cela ne crée aucun compte ni placement réel.",
      update_manual_asset:
        "Actualiser le nom, le type, la valeur déclarée ou la devise d’un actif manuel du patrimoine suivi.",
      delete_manual_asset:
        "Retirer un actif manuel du suivi du patrimoine, sans vendre le bien ni clôturer le compte correspondant.",
    };
    for (const action of Object.keys(descriptions) as MutationAction[]) {
      const schema = z
        .object({
          requestId: z
            .string()
            .min(1)
            .max(128)
            .regex(/^[\w.:-]+$/),
          input: mutationSchemas[action],
        })
        .strict();
      register(
        action,
        `${descriptions[action]} Modification immédiate des données de suivi uniquement, sans ordre de bourse ni transfert d’argent. requestId identifie cette écriture et doit être réutilisé uniquement pour son nouvel essai.`,
        schema,
        true,
        async (input) => {
          const data = schema.parse(input);
          return (
            await externalMutation(
              principal,
              action,
              data.input,
              data.requestId,
            )
          ).body;
        },
      );
    }
  }
  return server;
}
export function createMcpRoutes() {
  const router = Router();
  router.all("/", async (req, res, next) => {
    try {
      const allowedOrigins = [
        new URL(config.SITE_URL).origin,
        new URL(config.INTEGRATIONS_ORIGIN).origin,
        "https://chatgpt.com",
        "https://claude.ai",
      ];
      if (req.headers.origin && !allowedOrigins.includes(req.headers.origin)) {
        res.status(403).json({ error: "Origine non autorisée." });
        return;
      }
      if (req.hostname !== new URL(config.INTEGRATIONS_ORIGIN).hostname) {
        res.status(403).json({ error: "Hôte non autorisé." });
        return;
      }
      const handler = createMcpHandler(
        () => buildIntegrationMcpServer(req.integration!),
        { legacy: "stateless" },
      );
      await toNodeHandler(handler)(req, res, req.body);
    } catch (error) {
      next(error);
    }
  });
  return router;
}
