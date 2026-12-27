package com.folioma.widget

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

data class WidgetRect(
    val x: Float,
    val y: Float,
    val w: Float,
    val h: Float,
    val name: String,
    val percent: Float?,
    val color: String,
    val textColor: String
)

data class WidgetData(
    val portfolioName: String,
    val lastUpdated: String,
    val statusLabel: String,
    val totalValue: Double?,
    val dailyChangePercent: Double?,
    val rects: List<WidgetRect>
)

object WidgetDataReader {
    private const val PREFS_NAME = "com.folioma.widget"
    private const val KEY = "widgetData"

    fun read(context: Context): WidgetData? {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val json = prefs.getString(KEY, null) ?: return null

        return try {
            val obj = JSONObject(json)
            val todayStart = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            }.timeInMillis
            val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT).apply {
                timeZone = TimeZone.getTimeZone("UTC"); isLenient = false
            }
            val expired = try {
                iso.parse(obj.optString("dayStartAt"))?.time != todayStart ||
                    System.currentTimeMillis() >= (iso.parse(obj.optString("dayEndAt"))?.time ?: 0L) ||
                    android.icu.util.TimeZone.getCanonicalID(obj.optString("timeZone")) !=
                    android.icu.util.TimeZone.getCanonicalID(TimeZone.getDefault().id)
            } catch (_: Exception) { true }
            val expireTiles = expired && obj.optString("colorMode", "daily") == "daily"
            val statusLabel = obj.optString("statusLabel").let {
                if (it.startsWith("Données du ")) it else "Données du ${obj.optString("lastUpdated")} · $it"
            }
            val rectsArray = obj.getJSONArray("rects")
            val rects = mutableListOf<WidgetRect>()

            for (i in 0 until rectsArray.length()) {
                val r = rectsArray.getJSONObject(i)
                rects.add(
                    WidgetRect(
                        x = r.getDouble("x").toFloat(),
                        y = r.getDouble("y").toFloat(),
                        w = r.getDouble("w").toFloat(),
                        h = r.getDouble("h").toFloat(),
                        name = r.getString("name"),
                        percent = if (expireTiles || r.isNull("percent")) null else r.getDouble("percent").takeIf { it.isFinite() }?.toFloat(),
                        color = if (expireTiles) "#4b4b4b" else r.getString("color"),
                        textColor = if (expireTiles) "#ffffff" else r.getString("textColor")
                    )
                )
            }

            WidgetData(
                portfolioName = obj.getString("portfolioName"),
                lastUpdated = obj.getString("lastUpdated"),
                statusLabel = (if (expired) "Actualiser · " else "") + statusLabel,
                totalValue = if (obj.isNull("totalValue")) null else obj.getDouble("totalValue").takeIf { it.isFinite() },
                dailyChangePercent = if (expired || obj.isNull("dailyChangePercent")) null else obj.getDouble("dailyChangePercent").takeIf { it.isFinite() },
                rects = rects
            )
        } catch (e: Exception) {
            null
        }
    }
}
