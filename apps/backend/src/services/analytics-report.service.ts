import { sql, type SQL } from "drizzle-orm";
import { parisDay, AI_SOURCE_ALIASES, ANALYTICS_LANDING_PAGES } from "@folioma/core";
import type { AnalyticsOverview, AnalyticsPeriod } from "@folioma/shared-types";
import { db } from "../db/index.js";
import { config } from "../config.js";
import { stripeMajorAmount } from "./analytics.service.js";

async function rows<T>(query: SQL): Promise<T[]> {
  return (await db.execute(query)).rows as T[];
}
export async function analyticsOverview(
  period: AnalyticsPeriod,
  now = new Date(),
): Promise<AnalyticsOverview> {
  const endDate = parisDay(now);
  const date = new Date(`${endDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - period + 1);
  const startDate = date.toISOString().slice(0, 10);
  const start = sql`(${startDate}::date::timestamp AT TIME ZONE 'Europe/Paris')`;
  const end = sql`((${endDate}::date+1)::timestamp AT TIME ZONE 'Europe/Paris')`;
  const admins = JSON.stringify(
    (config.ADMIN_EMAILS ?? "")
      .split(",")
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean),
  );
  const realUser = sql`lower(u.email) NOT IN (SELECT jsonb_array_elements_text(${admins}::jsonb))`;
  // Legacy user timestamps were stored in the database session's time zone, without an offset.
  const signupTime = sql`(u.created_at AT TIME ZONE current_setting('TimeZone'))`;
  const campaignKeys = sql`COALESCE(attribution->>'source','Direct / inconnu') AS source,
    (COALESCE(attribution->>'campaign','Non renseignée') || COALESCE(' · ' || (attribution->>'campaignId'),'')) AS campaign,
    (COALESCE(attribution->>'adset','Non renseigné') || COALESCE(' · ' || (attribution->>'adsetId'),'')) AS adset,
    (COALESCE(attribution->>'ad','Non renseignée') || COALESCE(' · ' || (attribution->>'adId'),'')) AS ad`;
  const aiSource = sql`(${JSON.stringify(AI_SOURCE_ALIASES)}::jsonb ->> regexp_replace(lower(btrim(attribution->>'source')), '^www[.]', ''))`;
  const landingPage = sql`CASE WHEN ${JSON.stringify(ANALYTICS_LANDING_PAGES)}::jsonb ? (attribution->>'landingPage') THEN attribution->>'landingPage' ELSE NULL END`;
  const [
    settings,
    totals,
    revenue,
    daily,
    pages,
    transitions,
    ctaClicks,
    campaigns,
    aiAcquisition,
    activation,
    premium,
    retention,
    meta,
  ] = await Promise.all([
    rows<{ started_at: string; page_views_started_at: string }>(
      sql`SELECT started_at,page_views_started_at FROM analytics_settings WHERE id=1`,
    ),
    rows<AnalyticsOverview["totals"]>(sql`SELECT
      (SELECT COALESCE(sum(page_views),0)::integer FROM analytics_page_views WHERE day BETWEEN ${startDate}::date AND ${endDate}::date) AS "pageViews",
      (SELECT count(*)::integer FROM users u WHERE ${realUser} AND ${signupTime} >= ${start} AND ${signupTime} < ${end}) AS signups,
      (SELECT count(DISTINCT consent_id)::integer FROM analytics_events WHERE created_at >= ${start} AND created_at < ${end}) AS visitors,
      (SELECT count(DISTINCT user_id)::integer FROM analytics_events WHERE created_at >= ${start} AND created_at < ${end}) AS "activeUsers",
      (SELECT count(*)::integer FROM users u WHERE ${realUser} AND stripe_subscription_id IS NOT NULL AND stripe_subscription_status='active') AS "premiumActive",
      (SELECT count(*)::integer FROM analytics_subscriptions s JOIN users u ON u.id=s.user_id WHERE ${realUser} AND s.first_paid_at >= ${start} AND s.first_paid_at < ${end}) AS "newSubscriptions"`),
    rows<{ currency: string; amount: string }>(
      sql`SELECT currency,sum(amount_minor)::text AS amount FROM analytics_payments p JOIN users u ON u.id=p.user_id WHERE ${realUser} AND paid_at >= ${start} AND paid_at < ${end} GROUP BY currency`,
    ),
    rows<
      AnalyticsOverview["daily"][number]
    >(sql`WITH dates AS (SELECT generate_series(${startDate}::timestamp,${endDate}::timestamp,interval '1 day')::date AS day),
      signups AS (SELECT (${signupTime} AT TIME ZONE 'Europe/Paris')::date AS day,count(*)::integer AS n FROM users u WHERE ${realUser} AND ${signupTime} >= ${start} AND ${signupTime} < ${end} GROUP BY 1),
      visits AS (SELECT (created_at AT TIME ZONE 'Europe/Paris')::date AS day,count(DISTINCT consent_id)::integer AS visitors,count(DISTINCT user_id)::integer AS active FROM analytics_events WHERE created_at >= ${start} AND created_at < ${end} GROUP BY 1),
      page_views AS (SELECT day,sum(page_views)::integer AS n FROM analytics_page_views WHERE day BETWEEN ${startDate}::date AND ${endDate}::date GROUP BY day)
      SELECT d.day::text,COALESCE(s.n,0) AS signups,COALESCE(v.visitors,0) AS visitors,COALESCE(v.active,0) AS "activeUsers",COALESCE(p.n,0) AS "pageViews" FROM dates d LEFT JOIN signups s USING(day) LEFT JOIN visits v USING(day) LEFT JOIN page_views p USING(day) ORDER BY d.day`),
    rows<AnalyticsOverview["pages"][number]>(
      sql`SELECT surface || ':' || page || COALESCE(':' || view,'') AS label,count(*)::integer AS count FROM analytics_events WHERE name IN ('page_view','view_changed') AND created_at >= ${start} AND created_at < ${end} GROUP BY 1 ORDER BY count DESC LIMIT 20`,
    ),
    rows<AnalyticsOverview["transitions"][number]>(sql`WITH steps AS (
      SELECT consent_id,session_id,created_at,surface || ':' || page || COALESCE(':' || view,'') AS label,
      lag(surface || ':' || page || COALESCE(':' || view,'')) OVER (PARTITION BY consent_id,session_id ORDER BY created_at,id) AS previous
      FROM analytics_events WHERE name IN ('page_view','view_changed') AND created_at >= ${start} AND created_at < ${end})
      SELECT previous || ' → ' || label AS label,count(*)::integer AS count FROM steps WHERE previous IS NOT NULL AND previous <> label GROUP BY 1 ORDER BY count DESC LIMIT 15`),
    rows<AnalyticsOverview["ctaClicks"][number]>(sql`WITH clicks AS (
      SELECT e.id,e.consent_id,e.created_at,COALESCE(e.label,'inconnu') AS label,
      EXISTS (SELECT 1 FROM analytics_events r WHERE r.consent_id=e.consent_id AND r.session_id=e.session_id AND r.name='page_view' AND r.surface='web' AND r.page='/register' AND r.created_at >= e.created_at AND r.created_at <= e.created_at+interval '30 minutes') AS arrived
      FROM analytics_events e WHERE e.name='app_clicked' AND e.created_at >= ${start} AND e.created_at < ${end}),
      last_clicks AS (SELECT DISTINCT ON (a.user_id) c.label FROM analytics_accounts a JOIN users u ON u.id=a.user_id
      JOIN clicks c ON c.consent_id=a.signup_consent_id AND c.created_at <= a.created_at AND c.created_at >= a.created_at-interval '7 days'
      WHERE ${realUser} AND a.tracked_signup ORDER BY a.user_id,c.created_at DESC,c.id DESC)
      SELECT c.label,count(*)::integer AS clicks,count(*) FILTER (WHERE c.arrived)::integer AS arrivals,
      (SELECT count(*) FROM last_clicks l WHERE l.label=c.label)::integer AS signups FROM clicks c GROUP BY c.label ORDER BY clicks DESC,label`),
    rows<AnalyticsOverview["campaigns"][number]>(sql`WITH source_rows AS (
      SELECT ${campaignKeys},consent_id AS visitor,NULL::integer AS signup,NULL::integer AS subscription FROM analytics_events WHERE created_at >= ${start} AND created_at < ${end}
      UNION ALL SELECT ${campaignKeys},NULL,a.user_id,NULL FROM analytics_accounts a JOIN users u ON u.id=a.user_id WHERE ${realUser} AND a.tracked_signup AND a.created_at >= ${start} AND a.created_at < ${end}
      UNION ALL SELECT ${campaignKeys},NULL,NULL,s.id FROM analytics_subscriptions s JOIN analytics_accounts a ON a.user_id=s.user_id JOIN users u ON u.id=s.user_id WHERE ${realUser} AND a.tracked_signup AND s.first_paid_at >= ${start} AND s.first_paid_at < ${end})
      SELECT source,campaign,adset,ad,count(DISTINCT visitor)::integer AS visitors,count(DISTINCT signup)::integer AS signups,count(DISTINCT subscription)::integer AS subscriptions FROM source_rows GROUP BY 1,2,3,4 ORDER BY signups DESC,visitors DESC LIMIT 50`),
    rows<AnalyticsOverview["aiAcquisition"][number]>(sql`WITH first_payments AS (
      SELECT user_id,min(first_paid_at) AS paid_at FROM analytics_subscriptions WHERE first_paid_at IS NOT NULL GROUP BY user_id
    ), accounts AS (
      SELECT ${aiSource} AS source,${landingPage} AS landing_page,a.user_id,a.created_at,a.activated_at,p.paid_at
      FROM analytics_accounts a JOIN users u ON u.id=a.user_id LEFT JOIN first_payments p ON p.user_id=a.user_id
      WHERE ${realUser} AND a.tracked_signup
    ), observations AS (
      SELECT ${aiSource} AS source,${landingPage} AS landing_page,consent_id AS visitor,
        NULL::integer AS signup,NULL::integer AS activation,NULL::integer AS payment,
        false AS mature,false AS activated,false AS paid
      FROM analytics_events e
      WHERE e.created_at >= ${start} AND e.created_at < ${end}
        AND (e.user_id IS NULL OR EXISTS (SELECT 1 FROM users u WHERE u.id=e.user_id AND ${realUser}))
      UNION ALL
      SELECT source,landing_page,NULL,user_id,NULL,NULL,
        created_at+interval '7 days' <= ${now.toISOString()}::timestamptz AS mature,
        activated_at >= created_at AND activated_at <= created_at+interval '7 days',
        paid_at >= created_at AND paid_at <= created_at+interval '7 days'
      FROM accounts WHERE created_at >= ${start} AND created_at < ${end}
      UNION ALL
      SELECT source,landing_page,NULL,NULL,user_id,NULL,false,false,false
      FROM accounts WHERE activated_at >= ${start} AND activated_at < ${end}
      UNION ALL
      SELECT source,landing_page,NULL,NULL,NULL,user_id,false,false,false
      FROM accounts WHERE paid_at >= ${start} AND paid_at < ${end}
    )
    SELECT source,landing_page AS "landingPage",count(DISTINCT visitor)::integer AS visitors,
      count(DISTINCT signup)::integer AS signups,count(DISTINCT payment)::integer AS "firstPayments",
      count(DISTINCT activation)::integer AS activations,
      count(DISTINCT signup) FILTER (WHERE mature)::integer AS "matureSignups",
      count(DISTINCT signup) FILTER (WHERE mature AND activated)::integer AS "activatedWithin7Days",
      count(DISTINCT signup) FILTER (WHERE mature AND paid)::integer AS "paidWithin7Days"
    FROM observations WHERE source IS NOT NULL GROUP BY source,landing_page
    ORDER BY signups DESC,visitors DESC,source,landing_page NULLS LAST`),
    rows<{
      visitors: number;
      signups: number;
      activated: number;
    }>(sql`WITH visits AS (
      SELECT consent_id,min(created_at) AS arrived FROM analytics_events WHERE name='page_view' AND created_at >= ${start} AND created_at < ${end} GROUP BY consent_id)
      SELECT count(DISTINCT v.consent_id)::integer AS visitors,count(DISTINCT a.signup_consent_id)::integer AS signups,
      count(DISTINCT a.signup_consent_id) FILTER (WHERE a.activated_at >= a.created_at AND a.activated_at <= v.arrived+interval '7 days')::integer AS activated
      FROM visits v LEFT JOIN analytics_accounts a ON a.signup_consent_id=v.consent_id AND a.tracked_signup AND a.created_at >= v.arrived AND a.created_at <= v.arrived+interval '7 days'`),
    rows<{
      signups: number;
      paid: number;
    }>(sql`SELECT count(DISTINCT a.user_id)::integer AS signups,count(DISTINCT s.user_id)::integer AS paid FROM analytics_accounts a JOIN users u ON u.id=a.user_id LEFT JOIN analytics_subscriptions s ON s.user_id=a.user_id AND s.first_paid_at >= a.created_at AND s.first_paid_at <= a.created_at+interval '7 days'
      WHERE ${realUser} AND a.tracked_signup AND a.created_at >= ${start} AND a.created_at < ${end}`),
    rows<AnalyticsOverview["retention"][number]>(sql`WITH cohorts AS (
      SELECT a.user_id,(a.created_at AT TIME ZONE 'Europe/Paris')::date AS day FROM analytics_accounts a JOIN users u ON u.id=a.user_id WHERE ${realUser} AND a.tracked_signup AND a.created_at >= ${start} AND a.created_at < ${end}), offsets AS (SELECT unnest(ARRAY[1,7]) AS n)
      SELECT o.n AS day,count(c.user_id)::integer AS eligible,count(c.user_id) FILTER (WHERE EXISTS (SELECT 1 FROM analytics_events e WHERE e.user_id=c.user_id AND (e.created_at AT TIME ZONE 'Europe/Paris')::date=c.day+o.n))::integer AS returned
      FROM offsets o LEFT JOIN cohorts c ON c.day+o.n < ${endDate}::date GROUP BY o.n ORDER BY o.n`),
    rows<{
      pending: number;
      accepted: number;
      failed: number;
      last: string | null;
    }>(sql`SELECT count(*) FILTER (WHERE status IN ('pending','sending'))::integer AS pending,
      count(*) FILTER (WHERE status=${config.META_TEST_EVENT_CODE ? "test_accepted" : "accepted"})::integer AS accepted,
      count(*) FILTER (WHERE status IN ('failed','expired'))::integer AS failed,max(accepted_at) FILTER (WHERE status=${config.META_TEST_EVENT_CODE ? "test_accepted" : "accepted"}) AS last FROM analytics_meta_outbox WHERE test_event_code IS NOT DISTINCT FROM ${config.META_TEST_EVENT_CODE ?? null}`),
  ]);
  const mature =
    Date.parse(`${endDate}T00:00:00Z`) + 8 * 86400000 <= now.getTime();
  return {
    period,
    startDate,
    endDate,
    trackingStartedAt: new Date(settings[0].started_at).toISOString(),
    pageViewsStartedAt: new Date(settings[0].page_views_started_at).toISOString(),
    totals: totals[0],
    revenue: revenue.map((r) => ({
      currency: r.currency.toUpperCase(),
      amount: stripeMajorAmount(Number(r.amount), r.currency),
    })),
    daily,
    pages,
    transitions,
    ctaClicks,
    campaigns,
    aiAcquisition,
    activationFunnel: { ...activation[0], mature },
    premiumFunnel: { ...premium[0], mature },
    retention,
    meta: {
      enabled: config.FOLIOMA_META_ENABLED,
      configured: !!config.META_ACCESS_TOKEN,
      testMode: !!config.META_TEST_EVENT_CODE,
      pending: meta[0].pending,
      accepted: meta[0].accepted,
      failed: meta[0].failed,
      lastAcceptedAt: meta[0].last
        ? new Date(meta[0].last).toISOString()
        : null,
    },
  };
}
