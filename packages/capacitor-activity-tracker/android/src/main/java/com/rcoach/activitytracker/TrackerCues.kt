package com.rcoach.activitytracker

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.VibrationEffect
import android.os.Vibrator

/** Vibration à chaque kilomètre ; vibration et bip aux étapes et à l'objectif quand l'app est cachée. */
internal class TrackerCues(context: Context) {
    private val vibrator = context.getSystemService(Vibrator::class.java)
    private var tone: ToneGenerator? = null

    fun play(cues: Set<Cue>, appVisible: Boolean) {
        // App ouverte : c'est l'écran qui annonce étapes et objectif.
        val cue = cues.filter { it == Cue.KILOMETER || !appVisible }.maxOrNull() ?: return
        val pattern = when (cue) {
            Cue.KILOMETER -> longArrayOf(0, 400)
            Cue.STEP -> longArrayOf(0, 250, 150, 250)
            Cue.GOAL -> longArrayOf(0, 250, 150, 250, 150, 500)
        }
        vibrator?.vibrate(
            VibrationEffect.createWaveform(pattern, -1),
            AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build(),
        )
        if (cue != Cue.KILOMETER) beep()
    }

    private fun beep() {
        try {
            val generator = tone ?: ToneGenerator(AudioManager.STREAM_MUSIC, 90).also { tone = it }
            generator.startTone(ToneGenerator.TONE_PROP_BEEP2, 400)
        } catch (_: RuntimeException) {
            // Son indisponible : la vibration suffit.
        }
    }

    fun release() {
        tone?.release()
        tone = null
    }
}
