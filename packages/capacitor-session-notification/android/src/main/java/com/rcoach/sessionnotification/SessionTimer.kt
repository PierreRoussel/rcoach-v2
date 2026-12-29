package com.rcoach.sessionnotification

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * Réveil de secours du minuteur : prend le relais du service court au-delà de 3 minutes
 * (Android 14+) ou si le processus a été tué.
 */
internal object SessionTimer {
    fun schedule(context: Context, state: SessionState) {
        val endsAt = state.timerEndsAt
        if (endsAt == null) {
            cancel(context)
            return
        }
        val alarms = context.getSystemService(AlarmManager::class.java)
        val now = System.currentTimeMillis()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAt, pendingIntent(context))
        } else {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextWakeUp(now, endsAt), pendingIntent(context))
        }
    }

    fun cancel(context: Context) {
        context.getSystemService(AlarmManager::class.java).cancel(pendingIntent(context))
    }

    /**
     * Android 12+ : les alarmes exactes demandent une autorisation spéciale. Une alarme inexacte
     * peut glisser d'environ 75 % de son délai ; on vise donc assez tôt pour que, même en retard,
     * elle tombe avant la fin, et on se rapproche par étapes.
     */
    fun nextWakeUp(now: Long, endsAt: Long): Long {
        val remaining = endsAt - now
        return if (remaining <= 10_000) endsAt else now + remaining * 4 / 7
    }

    private fun pendingIntent(context: Context): PendingIntent = PendingIntent.getBroadcast(
        context,
        0,
        Intent(context, SessionActionReceiver::class.java).setAction(SessionActionReceiver.ACTION_TIMER),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
}
