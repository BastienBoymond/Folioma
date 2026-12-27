import { formatDailyPercent, lastSessionLabel, DAILY_BASIS_LABEL, dailyPercent } from "@folioma/core";
import { useAppStore } from "../../store/useAppStore";
import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  StyleSheet,
} from "react-native";
import {
  ExternalLink,
  Bot,
  Lock,
  TrendingUp,
  TrendingDown,
} from "lucide-react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { Article } from "../../services/api";
import * as api from "../../services/api";
import { useAuthStore } from "../../store/useAuthStore";
import { useCurrency } from "../../hooks/useCurrency";
import { colors, spacing, radius } from "../../theme";
import type { TreemapStackParams } from "../../navigation/types";

type Props = NativeStackScreenProps<TreemapStackParams, "Articles">;

export function ArticlesScreen({ route, navigation }: Props) {
  const stock = useAppStore((state) => state.enrichedStocks.find((s) => s.id === route.params.stock.id)) ?? { ...route.params.stock, quoteStatus: "stale" as const };
  const { user, loggedIn } = useAuthStore();
  const { fmt } = useCurrency();
  const isPremium = loggedIn && user?.tier === "paid";

  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [summary, setSummary] = useState("");
  const [sentiment, setSentiment] = useState<"bullish" | "bearish" | "">("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [hasNewArticles, setHasNewArticles] = useState(false);

  const assetType = stock.assetType ?? "stock";
  const externalUrl =
    assetType === "crypto"
      ? `https://www.binance.com/trade/${stock.code}_USDT`
      : `https://www.boursorama.com/cours/${stock.code}/`;

  useEffect(() => {
    setLoading(true);
    setError("");
    setArticles([]);
    setSummary("");
    setSentiment("");
    setSummaryError("");
    setHasNewArticles(false);

    const articlesP = api.getArticles(stock.code, assetType, stock.name);
    const cachedP =
      loggedIn && isPremium
        ? api.getCachedSummary(stock.code)
        : Promise.resolve({ cached: false as const });

    Promise.all([articlesP, cachedP])
      .then(([fetchedArticles, cachedResult]) => {
        setArticles(fetchedArticles);

        if (cachedResult.cached && cachedResult.summary) {
          setSummary(cachedResult.summary);
          setSentiment(cachedResult.sentiment ?? "bullish");

          if (fetchedArticles.length > 0 && cachedResult.lastArticleDate) {
            const latestArticle = Math.max(
              ...fetchedArticles.map((a) =>
                new Date(a.publishedAt).getTime()
              )
            );
            const cachedDate = new Date(
              cachedResult.lastArticleDate
            ).getTime();
            setHasNewArticles(latestArticle > cachedDate);
          }
        } else if (fetchedArticles.length > 0) {
          setHasNewArticles(true);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [stock.code, assetType]);

  const handleGenerateSummary = useCallback(async () => {
    if (!loggedIn || !isPremium) return;
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const result = await api.getAiSummary(stock.code, assetType, stock.name);
      setSummary(result.summary);
      setSentiment(result.sentiment);
      setHasNewArticles(false);
    } catch (err: any) {
      if (err.message === "PREMIUM_REQUIRED") {
        setSummaryError("Abonnement Premium requis pour le résumé IA.");
      } else {
        setSummaryError(err.message);
      }
    } finally {
      setSummaryLoading(false);
    }
  }, [loggedIn, isPremium, stock.code, assetType, stock.name]);

  const handleOpenExternal = () => Linking.openURL(externalUrl);

  const handleUpgrade = () => {
    navigation.getParent()?.navigate("AccountTab", { screen: "Account" });
  };

  const changeColor =
    !Number.isFinite(dailyPercent(stock)) || dailyPercent(stock) === 0 ? colors.textMuted : dailyPercent(stock) > 0 ? colors.up : colors.down;
  const changeBg =
    !Number.isFinite(dailyPercent(stock)) || dailyPercent(stock) === 0 ? colors.surface : dailyPercent(stock) > 0 ? colors.upBg : colors.downBg;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Stock Header */}
      <View style={styles.stockHeader}>
        <View style={styles.stockHeaderLeft}>
          <View style={styles.nameRow}>
            <Text style={styles.stockName}>{stock.name}</Text>
            <View
              style={[
                styles.typeBadge,
                assetType === "crypto" && styles.typeBadgeCrypto,
              ]}
            >
              <Text style={styles.typeText}>
                {assetType === "crypto" ? "Crypto" : "Action"}
              </Text>
            </View>
          </View>
          <View style={styles.priceRow}>
            <Text style={styles.price}>
              {fmt(stock.currentPrice, stock.currency)}
            </Text>
            <View style={[styles.changeBadge, { backgroundColor: changeBg }]}>
              <Text style={[styles.changeText, { color: changeColor }]}>
                {formatDailyPercent(dailyPercent(stock))}
              </Text>
            </View>
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 11 }}>{DAILY_BASIS_LABEL}</Text>
          {lastSessionLabel(stock) && <Text style={{ color: colors.textMuted, fontSize: 11 }}>{lastSessionLabel(stock)}</Text>}
        </View>
        <TouchableOpacity
          style={styles.externalBtn}
          onPress={handleOpenExternal}
        >
          <ExternalLink size={18} color={colors.text} />
        </TouchableOpacity>
      </View>

      {/* AI Summary Section */}
      <View style={styles.aiSection}>
        <View style={styles.aiHeader}>
          <Bot size={16} color={colors.accent} />
          <Text style={styles.aiTitle}>Résumé IA</Text>
          {sentiment !== "" && (
            <View
              style={[
                styles.sentimentBadge,
                {
                  backgroundColor:
                    sentiment === "bullish" ? colors.upBg : colors.downBg,
                },
              ]}
            >
              {sentiment === "bullish" ? (
                <TrendingUp size={12} color={colors.up} />
              ) : (
                <TrendingDown size={12} color={colors.down} />
              )}
              <Text
                style={[
                  styles.sentimentText,
                  {
                    color:
                      sentiment === "bullish" ? colors.up : colors.down,
                  },
                ]}
              >
                {sentiment === "bullish" ? "Bullish" : "Bearish"}
              </Text>
            </View>
          )}
        </View>

        {!loggedIn || !isPremium ? (
          <TouchableOpacity style={styles.aiLocked} onPress={handleUpgrade}>
            <Lock size={16} color={colors.textMuted} />
            <Text style={styles.aiLockedText}>
              {!loggedIn
                ? "Connectez-vous et passez en Premium pour le résumé IA"
                : "Passer en Premium →"}
            </Text>
          </TouchableOpacity>
        ) : (
          <>
            {summary !== "" && (
              <Text style={styles.aiContent}>{summary}</Text>
            )}
            {summaryError !== "" && (
              <Text style={styles.aiError}>{summaryError}</Text>
            )}
            {hasNewArticles && (
              <TouchableOpacity
                style={styles.generateBtn}
                onPress={handleGenerateSummary}
                disabled={summaryLoading}
              >
                {summaryLoading ? (
                  <View style={styles.generateRow}>
                    <ActivityIndicator size="small" color={colors.white} />
                    <Text style={styles.generateText}>
                      Analyse en cours…
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.generateText}>
                    {summary
                      ? "Regénérer le résumé IA"
                      : "Générer le résumé IA"}
                  </Text>
                )}
              </TouchableOpacity>
            )}
            {!loading && !summary && !hasNewArticles && !summaryError && (
              <Text style={styles.aiEmpty}>
                Aucun article disponible pour l'analyse
              </Text>
            )}
          </>
        )}
      </View>

      {/* Articles List */}
      <View style={styles.articlesSection}>
        <Text style={styles.sectionTitle}>Actualités</Text>

        {loading && (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.textSecondary} />
            <Text style={styles.loadingText}>
              Chargement des articles…
            </Text>
          </View>
        )}

        {error !== "" && <Text style={styles.errorText}>{error}</Text>}

        {!loading && !error && articles.length === 0 && (
          <Text style={styles.emptyText}>
            Aucun article trouvé pour {stock.name}
          </Text>
        )}

        {articles.map((article, i) => (
          <TouchableOpacity
            key={i}
            style={styles.articleCard}
            onPress={() => Linking.openURL(article.url)}
            activeOpacity={0.7}
          >
            <View style={styles.articleMeta}>
              <Text style={styles.articleSource}>{article.source}</Text>
              <Text style={styles.articleDate}>
                {new Date(article.publishedAt).toLocaleDateString("fr-FR", {
                  day: "numeric",
                  month: "short",
                })}
              </Text>
            </View>
            <Text style={styles.articleTitle}>{article.title}</Text>
            {article.content ? (
              <Text style={styles.articleContent} numberOfLines={4}>
                {article.content.slice(0, 400)}
              </Text>
            ) : article.description ? (
              <Text style={styles.articleContent} numberOfLines={3}>
                {article.description}
              </Text>
            ) : null}
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: 40,
  },

  // Stock Header
  stockHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  stockHeaderLeft: {
    flex: 1,
    gap: spacing.xs,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  stockName: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "700",
  },
  typeBadge: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.xs,
  },
  typeBadgeCrypto: {
    backgroundColor: "rgba(243, 186, 47, 0.15)",
  },
  typeText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  price: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "300",
  },
  changeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.xs,
  },
  changeText: {
    fontSize: 13,
    fontWeight: "600",
  },
  externalBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
    alignItems: "center",
  },

  // AI Section
  aiSection: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.md,
  },
  aiHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  aiTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
  },
  sentimentBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.xs,
  },
  sentimentText: {
    fontSize: 11,
    fontWeight: "700",
  },
  aiLocked: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  aiLockedText: {
    color: colors.textMuted,
    fontSize: 13,
    flex: 1,
  },
  aiContent: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
  },
  aiError: {
    color: colors.down,
    fontSize: 13,
  },
  aiEmpty: {
    color: colors.textMuted,
    fontSize: 13,
    fontStyle: "italic",
  },
  generateBtn: {
    backgroundColor: colors.accent,
    borderRadius: radius.sm,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  generateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  generateText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
  },

  // Articles
  articlesSection: {
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  errorText: {
    color: colors.down,
    fontSize: 13,
    paddingVertical: spacing.md,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
    paddingVertical: spacing.lg,
    textAlign: "center",
  },
  articleCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  articleMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  articleSource: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  articleDate: {
    color: colors.textMuted,
    fontSize: 11,
  },
  articleTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
  },
  articleContent: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.xs,
  },
});
