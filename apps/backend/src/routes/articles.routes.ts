import { Router } from "express";
import { eq } from "drizzle-orm";
import { config } from "../config.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePaid } from "../middleware/tier.middleware.js";
import { ERR } from "../constants/errors.js";
import { db } from "../db/index.js";
import { aiAnalyses } from "../db/schema.js";

export const articlesRoutes = Router();

// ── Types ───────────────────────────────────────────────────────────

interface ArticleResult {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  description: string;
  content: string;
}

// ── Helpers ─────────────────────────────────────────────────────────

function buildSearchQuery(code: string, assetType: string, name?: string): string {
  if (assetType === "crypto") {
    return `${name || code} crypto`;
  }
  // For stocks/ETFs, prefer the name (e.g. "Amundi MSCI World") over the code (e.g. "1rTCW")
  return `${name || code} bourse`;
}

/** Extract all text between an XML open/close tag (first match). */
function xmlText(xml: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`);
  const m = xml.match(re);
  if (!m) return "";
  return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
}

/** Extract an attribute value from the first occurrence of a tag. */
function xmlAttr(xml: string, tag: string, attr: string): string {
  const re = new RegExp(`<${tag}[^>]*?\\s${attr}=["']([^"']*)["']`, "i");
  const m = xml.match(re);
  return m ? m[1] : "";
}

/** Decode HTML entities. */
function decodeEntities(str: string): string {
  return str
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}


/** Extract readable text from an article HTML page. */
function extractArticleText(html: string): string {
  // Try to isolate <article> content first, fallback to full body
  const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  const zone = articleMatch ? articleMatch[1] : html;

  // Extract text from <p> tags
  const paragraphs: string[] = [];
  const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let m: RegExpExecArray | null;
  while ((m = pRegex.exec(zone)) !== null) {
    const text = decodeEntities(
      m[1].replace(/<[^>]+>/g, "")
    )
      .replace(/\s+/g, " ")
      .trim();
    if (text.length > 30) paragraphs.push(text);
  }

  return paragraphs.join("\n\n").slice(0, 3000);
}

/** Fetch article page content with timeout. */
async function fetchPageContent(url: string): Promise<string> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "fr-FR,fr;q=0.9",
      },
    });
    clearTimeout(timeout);
    if (!res.ok) return "";
    const html = await res.text();
    return extractArticleText(html);
  } catch {
    return "";
  }
}

interface RssItem {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  description: string;
}

/** Parse Google News RSS XML. */
function parseRss(xml: string): RssItem[] {
  const items: RssItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const title = xmlText(block, "title");
    const link = xmlText(block, "link");
    const pubDate = xmlText(block, "pubDate");
    const source = xmlText(block, "source");

    // Decode entities FIRST, then strip HTML tags (was reversed before)
    const rawDesc = xmlText(block, "description");
    const description = decodeEntities(rawDesc)
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (title && link) {
      items.push({
        title,
        source: source || "Google News",
        url: link,
        publishedAt: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
        description,
      });
    }
  }

  return items;
}

async function fetchNewsArticles(
  code: string,
  assetType: string,
  name?: string
): Promise<ArticleResult[]> {
  const query = encodeURIComponent(buildSearchQuery(code, assetType, name));
  const url = `https://news.google.com/rss/search?q=${query}&hl=fr&gl=FR&ceid=FR:fr`;

  const res = await fetch(url);
  if (!res.ok) {
    console.error("Google News RSS error:", res.status);
    throw Object.assign(new Error(ERR.ARTICLES_FETCH_FAILED), { status: 502 });
  }

  const xml = await res.text();
  const rssItems = parseRss(xml).slice(0, 10);

  // Fetch article content in parallel
  const articles = await Promise.all(
    rssItems.map(async (item): Promise<ArticleResult> => {
      const content = await fetchPageContent(item.url);
      return {
        ...item,
        description: content
          ? content.split("\n\n")[0].slice(0, 300)
          : item.description,
        content,
      };
    })
  );

  return articles;
}

async function generateAiSummary(
  code: string,
  assetType: string,
  articles: ArticleResult[],
  name?: string
): Promise<{ summary: string; sentiment: "bullish" | "bearish" }> {
  if (!config.ANTHROPIC_API_KEY) {
    throw Object.assign(new Error(ERR.AI_NOT_CONFIGURED), { status: 503 });
  }

  const typeLabel = assetType === "crypto" ? "cryptomonnaie" : "action";
  const articleSnippets = articles
    .slice(0, 8)
    .map((a, i) => {
      const body = a.content || a.description;
      const trimmed = body.length > 500 ? body.slice(0, 500) + "…" : body;
      return `[${i + 1}] ${a.title} (${a.source}, ${new Date(a.publishedAt).toLocaleDateString("fr-FR")})\n${trimmed}`;
    })
    .join("\n\n");

  const label = name || code;
  const prompt = `Tu es un analyste financier. Voici des articles récents sur ${label} (${typeLabel}).

Articles:
${articleSnippets}

Réponds UNIQUEMENT en JSON valide avec cette structure exacte :
{"summary": "...", "sentiment": "bullish ou bearish"}

- summary : résumé concis (max 150 mots) en français expliquant pourquoi cette ${typeLabel} monte ou baisse en ce moment, basé uniquement sur ces articles. Sois factuel et objectif. Texte brut sans formatage markdown.
- sentiment : "bullish" si la tendance est positive/haussière, "bearish" si négative/baissière.`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 512,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    console.error("Anthropic API error:", res.status, await res.text());
    throw Object.assign(new Error(ERR.AI_SUMMARY_FAILED), { status: 502 });
  }

  const data = (await res.json()) as {
    content: Array<{ type: string; text: string }>;
  };

  const textBlock = data.content.find((b) => b.type === "text");
  const raw = textBlock?.text ?? "";

  // Strip markdown code fences if the model wrapped its response
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();

  try {
    const parsed = JSON.parse(cleaned);
    return {
      summary: parsed.summary ?? raw,
      sentiment: parsed.sentiment === "bearish" ? "bearish" : "bullish",
    };
  } catch {
    return { summary: raw, sentiment: "bullish" };
  }
}

// ── Routes ──────────────────────────────────────────────────────────

// GET /articles/:code — Public, no auth needed
articlesRoutes.get("/:code", async (req, res, next) => {
  try {
    const code = req.params.code as string;
    const assetType = (req.query.assetType as string) || "stock";
    const name = (req.query.name as string) || undefined;

    const articles = await fetchNewsArticles(code, assetType, name);
    res.json({ articles });
  } catch (err: any) {
    if (err.status) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    next(err);
  }
});

// GET /articles/:code/summary — Return cached AI summary if available
articlesRoutes.get(
  "/:code/summary",
  requireAuth,
  requirePaid,
  async (req, res, next) => {
    try {
      const code = req.params.code as string;
      const cached = await db.query.aiAnalyses.findFirst({
        where: eq(aiAnalyses.code, code),
      });

      if (!cached) {
        res.json({ cached: false });
        return;
      }

      res.json({
        cached: true,
        summary: cached.summary,
        sentiment: cached.sentiment,
        lastArticleDate: cached.lastArticleDate.toISOString(),
      });
    } catch (err: any) {
      if (err.status) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      next(err);
    }
  }
);

// POST /articles/:code/summary — Premium only
articlesRoutes.post(
  "/:code/summary",
  requireAuth,
  requirePaid,
  async (req, res, next) => {
    try {
      const code = req.params.code as string;
      const assetType = (req.body?.assetType as string) || "stock";
      const name = (req.body?.name as string) || undefined;

      // Fetch articles to find the latest article date
      const articles = await fetchNewsArticles(code, assetType, name);

      if (articles.length === 0) {
        // No articles at all — return cached analysis if we have one
        const cached = await db.query.aiAnalyses.findFirst({
          where: eq(aiAnalyses.code, code),
        });
        if (cached) {
          res.json({ summary: cached.summary, sentiment: cached.sentiment, cached: true });
          return;
        }
        res.json({
          summary: `Aucun article récent trouvé pour ${code}. Impossible de générer un résumé.`,
        });
        return;
      }

      // Find the most recent article date
      const latestArticleDate = new Date(
        Math.max(...articles.map((a) => new Date(a.publishedAt).getTime()))
      );

      // Check cache: if last_article_date matches, return cached result
      const cached = await db.query.aiAnalyses.findFirst({
        where: eq(aiAnalyses.code, code),
      });

      if (cached && cached.lastArticleDate.getTime() === latestArticleDate.getTime()) {
        res.json({ summary: cached.summary, sentiment: cached.sentiment, cached: true });
        return;
      }

      // New articles available — generate fresh AI summary
      const result = await generateAiSummary(code, assetType, articles, name);

      // Upsert cache
      if (cached) {
        await db
          .update(aiAnalyses)
          .set({
            summary: result.summary,
            sentiment: result.sentiment,
            assetType,
            lastArticleDate: latestArticleDate,
            updatedAt: new Date(),
          })
          .where(eq(aiAnalyses.code, code));
      } else {
        await db.insert(aiAnalyses).values({
          code,
          assetType,
          summary: result.summary,
          sentiment: result.sentiment,
          lastArticleDate: latestArticleDate,
        });
      }

      res.json({ summary: result.summary, sentiment: result.sentiment, cached: false });
    } catch (err: any) {
      if (err.status) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      next(err);
    }
  }
);
