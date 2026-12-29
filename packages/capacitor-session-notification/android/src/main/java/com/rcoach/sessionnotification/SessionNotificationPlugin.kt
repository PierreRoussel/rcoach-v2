package com.rcoach.sessionnotification

import android.content.Intent
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray

@CapacitorPlugin(name = "SessionNotification")
class SessionNotificationPlugin : Plugin() {
    @Volatile
    private var opened = false

    private val app get() = context.applicationContext

    override fun load() {
        SessionController.plugin = this
        readOpenIntent(activity?.intent)
    }

    override fun handleOnNewIntent(intent: Intent) = readOpenIntent(intent)

    override fun handleOnStart() = SessionController.onAppVisible(app)

    override fun handleOnStop() = SessionController.onAppHidden(app)

    override fun handleOnDestroy() {
        if (SessionController.plugin === this) SessionController.plugin = null
    }

    @PluginMethod
    fun update(call: PluginCall) {
        val plan = call.getString("planJson")
        if (plan.isNullOrBlank()) {
            call.reject("planJson is required")
            return
        }
        try {
            call.resolve(JSObject().put("accepted", SessionController.update(app, plan)))
        } catch (error: Exception) {
            call.reject("Invalid plan", error)
        }
    }

    @PluginMethod
    fun drain(call: PluginCall) {
        val result = JSObject()
            .put("eventsJson", JSONArray(SessionController.events(app)).toString())
            .put("opened", opened)
        opened = false
        call.resolve(result)
    }

    @PluginMethod
    fun ack(call: PluginCall) {
        SessionController.ack(app, call.getInt("upTo") ?: 0)
        call.resolve()
    }

    @PluginMethod
    fun clear(call: PluginCall) {
        SessionController.clear(app)
        call.resolve()
    }

    fun emitAction() = notifyListeners("sessionAction", JSObject())

    private fun readOpenIntent(intent: Intent?) {
        if (intent?.getBooleanExtra(SessionNotifications.EXTRA_OPEN, false) != true) return
        intent.removeExtra(SessionNotifications.EXTRA_OPEN)
        opened = true
        emitAction()
    }
}
