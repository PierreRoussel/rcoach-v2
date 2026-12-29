package com.rcoach.sessionnotification

import android.content.Context
import android.util.Log

/** Seul point d'écriture de l'état : plugin, boutons, alarme et service passent par ici. */
object SessionController {
    private const val TAG = "SessionNotification"
    private const val PREFS = "rcoach_session_notification"
    private const val KEY_STATE = "state"

    @Volatile
    var plugin: SessionNotificationPlugin? = null

    /** L'app est à l'écran : pas de notification, l'app tient elle-même ses minuteurs. */
    private var appVisible = false

    @Synchronized
    fun update(context: Context, planJson: String): Boolean {
        val previous = load(context)
        if (previous != null && previous.events.isNotEmpty()) return false
        val received = SessionState.fromJson(planJson).copy(nextEventId = previous?.nextEventId ?: 1)
        val plan = received.copy(restOver = previous?.key == received.key && previous.restOver)
        // L'app confirme ce qui est déjà affiché : reposter couperait l'alerte de fin de repos.
        if (plan == previous) return true
        save(context, plan)
        if (!appVisible) show(context, plan, alert = false)
        return true
    }

    @Synchronized
    fun events(context: Context): List<org.json.JSONObject> = load(context)?.events ?: emptyList()

    @Synchronized
    fun ack(context: Context, upTo: Int) {
        load(context)?.let { save(context, it.ack(upTo)) }
    }

    @Synchronized
    fun clear(context: Context) {
        prefs(context).edit().clear().commit()
        hide(context)
    }

    @Synchronized
    fun onAppVisible(context: Context) {
        appVisible = true
        hide(context)
        // Sans notification rien n'a été signalé : l'app garde son propre bip de fin de repos.
        if (!SessionNotifications.enabled(context)) return
        // Échéance passée sans que le minuteur ait pu sonner : l'app doit la connaître.
        val state = load(context) ?: return
        val settled = state.settle(System.currentTimeMillis())
        if (settled !== state) store(context, settled)
    }

    @Synchronized
    fun onAppHidden(context: Context) {
        appVisible = false
        val state = load(context) ?: return
        show(context, state, alert = false)
    }

    @Synchronized
    fun onAction(context: Context, key: String?) {
        // Un repos tout juste fini change la clé : le bouton « Passer » n'a alors plus d'objet.
        val state = load(context) ?: return
        if (key != state.key) {
            Log.d(TAG, "bouton périmé ignoré")
            return
        }
        val next = state.act(System.currentTimeMillis())
        store(context, next)
        if (!appVisible) show(context, next, alert = false)
    }

    /** Échéance atteinte. Peut être appelé deux fois (service et alarme) : sans effet la seconde. */
    @Synchronized
    fun onTimer(context: Context) {
        if (appVisible) return
        val state = load(context) ?: return
        val settled = state.settle(System.currentTimeMillis())
        if (settled === state) {
            SessionTimer.schedule(context, state)
            return
        }
        store(context, settled)
        show(context, settled, alert = true)
    }

    @Synchronized
    fun currentIfHidden(context: Context): SessionState? = if (appVisible) null else load(context)

    private fun show(context: Context, state: SessionState, alert: Boolean) {
        if (!SessionNotifications.enabled(context)) return
        val timed = state.timerEndsAt != null
        SessionNotifications.post(context, state, alert)
        SessionTimer.schedule(context, state)
        if (timed) SessionTimerService.start(context) else SessionTimerService.finish()
    }

    private fun hide(context: Context) {
        SessionTimer.cancel(context)
        SessionTimerService.finish()
        SessionNotifications.cancel(context)
    }

    private fun store(context: Context, state: SessionState) {
        save(context, state)
        plugin?.emitAction()
    }

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun load(context: Context): SessionState? {
        val text = prefs(context).getString(KEY_STATE, null) ?: return null
        return try {
            SessionState.fromJson(text)
        } catch (error: Exception) {
            Log.w(TAG, "état illisible, effacé", error)
            prefs(context).edit().clear().apply()
            null
        }
    }

    /** `commit` : le processus peut être tué juste après un appui sur un bouton. */
    private fun save(context: Context, state: SessionState) {
        prefs(context).edit().putString(KEY_STATE, state.toJson()).commit()
    }
}
