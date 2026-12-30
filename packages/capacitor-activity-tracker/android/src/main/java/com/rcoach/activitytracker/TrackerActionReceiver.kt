package com.rcoach.activitytracker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Bouton « Pause » ou « Reprendre » de la notification. */
class TrackerActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // L'action porte le geste voulu : un double appui ne fait pas pause puis reprise.
        when (intent.action) {
            PAUSE -> Tracker.setPaused(true, System.currentTimeMillis(), NOTIFICATION)
            RESUME -> Tracker.setPaused(false, System.currentTimeMillis(), NOTIFICATION)
        }
    }

    companion object {
        const val PAUSE = "com.rcoach.activitytracker.PAUSE"
        const val RESUME = "com.rcoach.activitytracker.RESUME"
        private const val NOTIFICATION = "n"
    }
}
