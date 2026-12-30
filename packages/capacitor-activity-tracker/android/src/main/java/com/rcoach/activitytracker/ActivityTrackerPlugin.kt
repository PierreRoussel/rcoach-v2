package com.rcoach.activitytracker

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

@CapacitorPlugin(
    name = "ActivityTracker",
    permissions = [
        Permission(
            alias = ActivityTrackerPlugin.LOCATION,
            strings = [Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION],
        ),
        Permission(alias = ActivityTrackerPlugin.NOTIFICATIONS, strings = ["android.permission.POST_NOTIFICATIONS"]),
    ],
)
class ActivityTrackerPlugin : Plugin() {
    private val app get() = context.applicationContext
    private var search: Positions? = null

    override fun load() {
        Tracker.plugin = this
    }

    override fun handleOnStart() {
        Tracker.appVisible = true
        emitUpdate()
    }

    override fun handleOnStop() {
        Tracker.appVisible = false
        // Pas de position quand l'app n'est plus à l'écran et qu'aucune séance ne tourne.
        endSearch()
    }

    override fun handleOnDestroy() {
        endSearch()
        if (Tracker.plugin === this) Tracker.plugin = null
    }

    fun emitUpdate() = notifyListeners("trackUpdate", JSObject())

    /** La version publiée sans GPS ne déclare pas la localisation : l'app cache alors le choix. */
    private val supported: Boolean by lazy {
        val declared = app.packageManager
            .getPackageInfo(app.packageName, PackageManager.GET_PERMISSIONS)
            .requestedPermissions
        declared?.contains("android.permission.FOREGROUND_SERVICE_LOCATION") == true && Positions.hasGps(app)
    }

    private fun granted(permission: String) = app.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private fun statusObject(): JSObject {
        val permission = when {
            granted(Manifest.permission.ACCESS_FINE_LOCATION) -> "granted"
            granted(Manifest.permission.ACCESS_COARSE_LOCATION) -> "approximate"
            getPermissionState(LOCATION) == PermissionState.DENIED -> "denied"
            else -> "prompt"
        }
        return JSObject().put("supported", supported).put("permission", permission).put("locationOn", Positions.isOn(app))
    }

    @PluginMethod
    fun status(call: PluginCall) {
        call.resolve(if (supported) statusObject() else JSObject().put("supported", false).put("permission", "denied").put("locationOn", false))
    }

    @PluginMethod
    fun requestAccess(call: PluginCall) {
        if (!supported || granted(Manifest.permission.ACCESS_FINE_LOCATION)) {
            requestNotifications(call)
        } else {
            requestPermissionForAlias(LOCATION, call, "locationAnswered")
        }
    }

    @PermissionCallback
    private fun locationAnswered(call: PluginCall) = requestNotifications(call)

    /** Un refus n'empêche rien : la séance est suivie, seule la notification manque. */
    private fun requestNotifications(call: PluginCall) {
        val needed = supported && Build.VERSION.SDK_INT >= 33 &&
            granted(Manifest.permission.ACCESS_FINE_LOCATION) &&
            getPermissionState(NOTIFICATIONS) != PermissionState.GRANTED
        if (needed) requestPermissionForAlias(NOTIFICATIONS, call, "notificationsAnswered") else status(call)
    }

    @PermissionCallback
    private fun notificationsAnswered(call: PluginCall) = status(call)

    @PluginMethod
    fun openSettings(call: PluginCall) {
        val intent = if (granted(Manifest.permission.ACCESS_FINE_LOCATION)) {
            Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", app.packageName, null))
        }
        activity.startActivity(intent)
        call.resolve()
    }

    /** « Préparer » : cherche le signal avant le départ, sans rien garder. */
    @PluginMethod
    fun startSearch(call: PluginCall) = onMain(call) {
        if (supported && search == null) {
            search = Positions(app) { location ->
                if (location.hasAccuracy()) {
                    notifyListeners("signal", JSObject().put("accuracy", location.accuracy.toDouble()))
                }
            }.takeIf { it.start() }
        }
    }

    @PluginMethod
    fun stopSearch(call: PluginCall) = onMain(call) { endSearch() }

    private fun endSearch() {
        search?.stop()
        search = null
    }

    @PluginMethod
    fun start(call: PluginCall) = onMain(call) {
        check(supported && granted(Manifest.permission.ACCESS_FINE_LOCATION)) { "Localisation non autorisée" }
        endSearch()
        Tracker.start(
            app,
            TrackerConfig.parse(requireNotNull(call.getString("configJson")) { "configJson" }),
            startedAt = requireNotNull(call.getLong("startedAt")) { "startedAt" },
            paused = call.getBoolean("paused") ?: false,
            at = call.getLong("at") ?: System.currentTimeMillis(),
            step = call.getInt("stepIndex") ?: 0,
            stepAt = call.getDouble("stepStartedAt") ?: 0.0,
        )
    }

    @PluginMethod
    fun setPaused(call: PluginCall) = onMain(call) {
        Tracker.setPaused(call.getBoolean("paused") ?: false, call.getLong("at") ?: System.currentTimeMillis())
    }

    @PluginMethod
    fun setStep(call: PluginCall) = onMain(call) {
        Tracker.session?.setStep(call.getInt("index") ?: 0, call.getDouble("startedAt") ?: 0.0)
    }

    @PluginMethod
    fun stop(call: PluginCall) = onMain(call) { Tracker.stop(app) }

    @PluginMethod
    fun read(call: PluginCall) = attempt(call) {
        val id = requireNotNull(call.getString("sessionId")) { "sessionId" }
        val (text, next) = Tracker.files(app).read(id, call.getLong("from") ?: 0)
        call.resolve(JSObject().put("text", text).put("next", next))
    }

    @PluginMethod
    fun remove(call: PluginCall) = attempt(call) {
        Tracker.files(app).delete(requireNotNull(call.getString("sessionId")) { "sessionId" })
        call.resolve()
    }

    /** Déconnexion : arrête la séance et efface tous les tracés. */
    @PluginMethod
    fun clear(call: PluginCall) = onMain(call) {
        Tracker.stop(app)
        Tracker.files(app).clear()
    }

    private fun onMain(call: PluginCall, work: () -> Unit) {
        bridge.executeOnMainThread {
            attempt(call) {
                work()
                call.resolve()
            }
        }
    }

    private fun attempt(call: PluginCall, work: () -> Unit) {
        try {
            work()
        } catch (error: Exception) {
            // Jamais de position dans le message : il peut finir dans un rapport d'erreur.
            call.reject(error.javaClass.simpleName)
        }
    }

    companion object {
        const val LOCATION = "location"
        const val NOTIFICATIONS = "notifications"
    }
}
