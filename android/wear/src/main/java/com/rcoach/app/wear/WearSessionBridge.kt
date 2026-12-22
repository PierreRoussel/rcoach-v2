package com.rcoach.app.wear

import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import org.json.JSONObject

object WearSessionBridge {
    // replay = 1 : le dernier snapshot reçu (service en arrière-plan ou lecture au démarrage)
    // reste disponible pour le ViewModel, même s'il commence à collecter après l'émission.
    private val _snapshots = MutableSharedFlow<JSONObject>(
        replay = 1,
        onBufferOverflow = BufferOverflow.DROP_OLDEST,
    )

    val snapshots: SharedFlow<JSONObject> = _snapshots.asSharedFlow()

    /** `true` si ce snapshot (même horodatage téléphone) est déjà le dernier diffusé. */
    fun isCurrent(snapshot: JSONObject): Boolean {
        val last = snapshots.replayCache.lastOrNull() ?: return false
        return last.optText("updatedAt") == snapshot.optText("updatedAt")
    }

    fun emitSnapshot(snapshotJson: JSONObject) {
        _snapshots.tryEmit(snapshotJson)
    }
}
