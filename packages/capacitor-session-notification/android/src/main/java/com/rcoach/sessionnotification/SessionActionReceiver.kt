package com.rcoach.sessionnotification

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper

class SessionActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext
        when (intent.action) {
            ACTION_BUTTON -> SessionController.onAction(app, intent.data?.schemeSpecificPart)
            ACTION_TIMER -> {
                val endsAt = SessionController.currentIfHidden(app)?.timerEndsAt ?: return
                val remaining = endsAt - System.currentTimeMillis()
                if (remaining !in 1..MAX_WAIT_MS) {
                    // Échéance passée, ou encore lointaine : `onTimer` règle ou reprogramme.
                    SessionController.onTimer(app)
                    return
                }
                val pending = goAsync()
                Handler(Looper.getMainLooper()).postDelayed({
                    SessionController.onTimer(app)
                    pending.finish()
                }, remaining)
            }
        }
    }

    companion object {
        const val ACTION_BUTTON = "com.rcoach.sessionnotification.BUTTON"
        const val ACTION_TIMER = "com.rcoach.sessionnotification.TIMER"

        /** Un récepteur dispose d'environ 10 s ; les alarmes se rapprochent jusque-là. */
        private const val MAX_WAIT_MS = 8_000L
    }
}
