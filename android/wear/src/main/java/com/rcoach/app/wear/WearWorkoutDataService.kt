package com.rcoach.app.wear

import android.util.Log
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.WearableListenerService

class WearWorkoutDataService : WearableListenerService() {
    override fun onDataChanged(dataEvents: DataEventBuffer) {
        for (event in dataEvents) {
            if (event.type != DataEvent.TYPE_CHANGED) {
                continue
            }

            if (event.dataItem.uri.path != WORKOUT_SNAPSHOT_PATH) {
                continue
            }

            val snapshot = parseWorkoutSnapshot(event) ?: continue
            Log.i("RCoachWear", "Séance reçue du Data Layer")

            WearOngoingSession.handleSnapshot(applicationContext, snapshot)
            WearSessionLauncher.handleSnapshot(applicationContext, snapshot)
            WearSessionBridge.emitSnapshot(snapshot)
        }
    }

    companion object {
        const val WORKOUT_SNAPSHOT_PATH = "/rcoach/workout_snapshot"
    }
}
