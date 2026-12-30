package com.rcoach.activitytracker

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Looper
import android.os.SystemClock

/** Une position par seconde, la plus précise que le téléphone sache donner. */
internal class Positions(context: Context, private val onPosition: (Location) -> Unit) {
    private val manager = context.service<LocationManager>()
    private val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) = onPosition(location)

        // Vides avant Android 11 : sans elles, l'app plante quand la localisation est coupée.
        override fun onProviderEnabled(provider: String) = Unit

        override fun onProviderDisabled(provider: String) = Unit

        @Deprecated("Plus appelée depuis Android 10")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
    }
    private var listening = false

    /** L'autorisation est vérifiée avant l'appel ; un refus de dernière minute rend `false`. */
    @SuppressLint("MissingPermission")
    fun start(): Boolean {
        if (listening) return true
        val provider = provider() ?: return false
        return try {
            manager.requestLocationUpdates(provider, 1_000L, 0f, listener, Looper.getMainLooper())
            listening = true
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun stop() {
        if (listening) manager.removeUpdates(listener)
        listening = false
    }

    private fun provider(): String? {
        val all = manager.allProviders
        return when {
            Build.VERSION.SDK_INT >= 31 && LocationManager.FUSED_PROVIDER in all -> LocationManager.FUSED_PROVIDER
            LocationManager.GPS_PROVIDER in all -> LocationManager.GPS_PROVIDER
            else -> null
        }
    }

    companion object {
        fun hasGps(context: Context) =
            LocationManager.GPS_PROVIDER in context.service<LocationManager>().allProviders

        fun isOn(context: Context): Boolean {
            val manager = context.service<LocationManager>()
            return if (Build.VERSION.SDK_INT >= 28) manager.isLocationEnabled
            else manager.isProviderEnabled(LocationManager.GPS_PROVIDER)
        }

        /** Heure du point selon l'horloge du téléphone, la même que celle du chrono. */
        fun timeOf(location: Location): Long =
            System.currentTimeMillis() - (SystemClock.elapsedRealtimeNanos() - location.elapsedRealtimeNanos) / 1_000_000
    }
}
