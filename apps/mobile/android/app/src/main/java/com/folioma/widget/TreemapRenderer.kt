package com.folioma.widget

import android.graphics.*

object TreemapRenderer {
    // Reference dimensions matching widget-bridge.ts
    private const val REF_WIDTH = 400f
    private const val REF_HEIGHT = 200f
    private const val CORNER_RADIUS = 16f

    fun render(data: WidgetData, widthPx: Int, heightPx: Int): Bitmap {
        val bitmap = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        // Clip to rounded rect for the whole widget
        val clipPath = Path().apply {
            addRoundRect(
                0f, 0f, widthPx.toFloat(), heightPx.toFloat(),
                CORNER_RADIUS, CORNER_RADIUS, Path.Direction.CW
            )
        }
        canvas.clipPath(clipPath)

        // Dark background
        canvas.drawColor(Color.parseColor("#1a1a2e"))

        val barHeight = heightPx * (if (data.statusLabel.isNotEmpty()) 0.16f else 0.1f)
        if (data.rects.isEmpty()) {
            drawEmptyState(canvas, widthPx, heightPx, if (data.statusLabel.isNotEmpty()) "Cours indisponible" else "Aucune donnée")
            drawTotalBar(canvas, data, widthPx, heightPx, barHeight, widthPx.toFloat() / REF_WIDTH)
            return bitmap
        }

        val treemapHeight = heightPx - barHeight

        val scaleX = widthPx.toFloat() / REF_WIDTH
        val scaleY = treemapHeight / REF_HEIGHT
        val gap = 1.5f
        val cellRadius = 6f

        val rectPaint = Paint().apply { isAntiAlias = true }
        val textPaint = Paint().apply {
            isAntiAlias = true
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val shadowPaint = Paint().apply {
            isAntiAlias = true
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            color = Color.argb(100, 0, 0, 0)
        }

        // Draw treemap cells (above the bar)
        for (rect in data.rects) {
            val left = rect.x * scaleX + gap
            val top = rect.y * scaleY + gap
            val right = (rect.x + rect.w) * scaleX - gap
            val bottom = (rect.y + rect.h) * scaleY - gap

            rectPaint.color = parseColor(rect.color)
            canvas.drawRoundRect(left, top, right, bottom, cellRadius, cellRadius, rectPaint)

            val cellW = right - left
            val cellH = bottom - top
            textPaint.color = parseColor(rect.textColor)

            if (cellW > 55f && cellH > 32f) {
                // Large cell: name + percentage
                val fontSize = (if (cellW > 120f) 13f else 10f) * scaleX
                textPaint.textSize = fontSize
                shadowPaint.textSize = fontSize

                val maxChars = if (cellW > 120f) 14 else 8
                val name = truncate(rect.name, maxChars)

                // Text with shadow for readability
                canvas.drawText(name, left + 7f, top + 16f * scaleY + 1f, shadowPaint)
                canvas.drawText(name, left + 6f, top + 16f * scaleY, textPaint)

                if (cellH > 55f) {
                    val pctSize = 11f * scaleX
                    textPaint.textSize = pctSize
                    shadowPaint.textSize = pctSize
                    val sign = if ((rect.percent ?: 0f) > 0) "+" else ""
                    val pctText = if (rect.percent == null) "—" else "$sign${"%.1f".format(rect.percent)}%"
                    canvas.drawText(pctText, left + 7f, top + 30f * scaleY + 1f, shadowPaint)
                    canvas.drawText(pctText, left + 6f, top + 30f * scaleY, textPaint)
                }
            } else if (cellW > 22f && cellH > 16f) {
                // Small cell: just short text centered
                val fontSize = 8f * scaleX
                textPaint.textSize = fontSize
                shadowPaint.textSize = fontSize
                textPaint.textAlign = Paint.Align.CENTER
                shadowPaint.textAlign = Paint.Align.CENTER

                val text = truncate(rect.name, 5)
                canvas.drawText(text, left + cellW / 2 + 0.5f, top + cellH / 2 + 4f, shadowPaint)
                canvas.drawText(text, left + cellW / 2, top + cellH / 2 + 3f, textPaint)

                textPaint.textAlign = Paint.Align.LEFT
                shadowPaint.textAlign = Paint.Align.LEFT
            }
        }

        // Draw total bar in the reserved bottom space
        drawTotalBar(canvas, data, widthPx, heightPx, barHeight, scaleX)

        return bitmap
    }

    private fun drawTotalBar(
        canvas: Canvas,
        data: WidgetData,
        widthPx: Int,
        heightPx: Int,
        barHeight: Float,
        scaleX: Float
    ) {
        val barTop = heightPx - barHeight

        // Solid dark background for the bar
        val barPaint = Paint().apply { color = Color.parseColor("#16213e") }
        canvas.drawRect(0f, barTop, widthPx.toFloat(), heightPx.toFloat(), barPaint)

        val textY = barTop + barHeight * (if (data.statusLabel.isNotEmpty()) 0.45f else 0.68f)
        if (data.statusLabel.isNotEmpty()) {
            val statusPaint = Paint().apply {
                isAntiAlias = true
                color = Color.LTGRAY
                textSize = barHeight * 0.23f
            }
            canvas.drawText(truncate(data.statusLabel, (widthPx / (statusPaint.textSize * 0.55f)).toInt()), 10f, barTop + barHeight * 0.88f, statusPaint)
        }

        // Total value on the left
        val totalPaint = Paint().apply {
            isAntiAlias = true
            color = Color.WHITE
            textSize = barHeight * 0.55f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText(formatCurrency(data.totalValue), 10f, textY, totalPaint)

        // Daily change on the right
        val isPositive = (data.dailyChangePercent ?: 0.0) > 0
        val neutral = data.dailyChangePercent == null || data.dailyChangePercent == 0.0
        val changePaint = Paint().apply {
            isAntiAlias = true
            textSize = barHeight * 0.45f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            textAlign = Paint.Align.RIGHT
            color = if (neutral) Color.LTGRAY else if (isPositive) Color.parseColor("#4ade80") else Color.parseColor("#f87171")
        }
        val sign = if (isPositive) "+" else ""
        canvas.drawText(
            if (data.dailyChangePercent == null) "—" else "$sign${"%.2f".format(data.dailyChangePercent)}%",
            widthPx - 10f,
            textY,
            changePaint
        )
    }

    private fun drawEmptyState(canvas: Canvas, widthPx: Int, heightPx: Int, message: String) {
        val paint = Paint().apply {
            isAntiAlias = true
            color = Color.parseColor("#666666")
            textSize = 14f * (widthPx / REF_WIDTH)
            textAlign = Paint.Align.CENTER
            typeface = Typeface.DEFAULT
        }
        canvas.drawText(message, widthPx / 2f, heightPx / 2f + 5f, paint)
    }

    private fun formatCurrency(value: Double?): String {
        if (value == null) return "—"
        val formatted = "%,.2f".format(value)
            .replace(",", "\u00A0") // non-breaking space as thousands separator
            .replace(".", ",")       // comma as decimal separator
        return "$formatted \u20AC"   // euro sign
    }

    private fun parseColor(colorStr: String): Int {
        return try {
            if (colorStr.startsWith("rgb(")) {
                val parts = colorStr
                    .removePrefix("rgb(")
                    .removeSuffix(")")
                    .split(",")
                    .map { it.trim().toInt() }
                Color.rgb(parts[0], parts[1], parts[2])
            } else {
                Color.parseColor(colorStr)
            }
        } catch (e: Exception) {
            Color.GRAY
        }
    }

    private fun truncate(str: String, max: Int): String {
        return if (str.length > max) str.take(max - 1) + "\u2026" else str
    }
}
