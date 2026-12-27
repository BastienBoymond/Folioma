package com.folioma.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Promise

class WidgetBridgeModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "WidgetBridge"

    @ReactMethod
    fun updateWidgetData(jsonData: String, promise: Promise) {
        try {
            val context = reactApplicationContext
            val prefs = context.getSharedPreferences(
                "com.folioma.widget",
                Context.MODE_PRIVATE
            )
            prefs.edit().putString("widgetData", jsonData).apply()

            // Trigger widget refresh
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val widgetIds = appWidgetManager.getAppWidgetIds(
                ComponentName(context, FoliomaWidget::class.java)
            )
            for (id in widgetIds) {
                FoliomaWidget.updateWidget(context, appWidgetManager, id)
            }

            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("WIDGET_ERROR", e.message)
        }
    }
}
