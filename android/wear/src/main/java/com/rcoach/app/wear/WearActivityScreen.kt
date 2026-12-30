package com.rcoach.app.wear

import android.view.HapticFeedbackConstants
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.material.Text
import kotlinx.coroutines.delay

private val ActivityMuted = Color(0xFFB0B0B5)
private val ActivityWarning = Color(0xFFFFB74D)
private val ActivityGrey = Color(0xFF2C2C2E)
private val ActivityDefault = Color(0xFFD2CABC)

/** Un appui part au téléphone ; l'écran ne change qu'à sa réponse, pour ne jamais afficher un faux score. */
@Composable
fun WearActivityScreen(
    activity: WearActivity,
    commandFailed: Boolean,
    commandPending: Boolean,
    onAction: (String) -> Unit,
) {
    val color = activity.color?.let { Color(it) } ?: ActivityDefault
    if (activity.finished) {
        WearScrollableScreen {
            ActivityText(activity.title, color, 14.sp)
            ActivityText(activity.clock(0L).text(), Color.White, 34.sp, FontWeight.Bold)
            ActivityText(stringResource(R.string.wear_activity_save_on_phone), ActivityMuted, 13.sp)
        }
        return
    }

    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(activity.runningSinceMs, activity.elapsedMs) {
        while (true) {
            now = System.currentTimeMillis()
            if (activity.runningSinceMs == null) break
            // Calé sur le changement de seconde affichée.
            delay(1000L - Math.floorMod(activity.activeMs(now), 1000L))
        }
    }
    val clock = activity.clock(now)
    CountdownBuzz(activity, clock)

    // « Terminer » demande confirmation : un appui involontaire ne coupe pas la séance.
    var confirming by remember(activity.sessionId) { mutableStateOf(false) }

    WearScrollableScreen {
        val value = activity.value
        val heading = if (activity.paused) stringResource(R.string.wear_activity_paused) else activity.title
        // Avec un score, le chrono tient sur la ligne du titre : les boutons restent à l'écran.
        ActivityText(if (value == null) heading else "$heading · ${clock.text()}", color, 14.sp)
        if (value == null) {
            ActivityText(clock.text(), Color.White, 38.sp, FontWeight.Bold)
        } else {
            ActivityText(value, Color.White, 32.sp, FontWeight.Bold)
        }
        if (clock.kind == WearActivityClock.Kind.START) {
            ActivityText(stringResource(R.string.wear_activity_get_ready), color, 14.sp)
        } else {
            activity.label?.let { ActivityText(it, color, 14.sp) }
            // Un message sur l'appui en cours prend la place du détail, sans pousser les boutons.
            if (!commandFailed && !commandPending) activity.detail?.let { ActivityText(it, ActivityMuted, 12.sp) }
        }
        if (commandFailed) {
            ActivityText(stringResource(R.string.wear_command_failed), ActivityWarning, 12.sp)
        } else if (commandPending) {
            ActivityText(stringResource(R.string.wear_activity_pending), ActivityMuted, 12.sp)
        }

        if (confirming) {
            ActivityText(stringResource(R.string.wear_activity_confirm_finish), Color.White, 14.sp)
            // Un bouton par ligne : « Reprendre » et « Terminer » se coupent sur une demi-largeur.
            ActivityButton(stringResource(R.string.wear_activity_keep), ActivityGrey, Color.White, Modifier.fillMaxWidth()) {
                confirming = false
            }
            ActivityButton(stringResource(R.string.wear_activity_finish), color, Color.Black, Modifier.fillMaxWidth()) {
                confirming = false
                onAction("finish")
            }
        } else {
            if (!activity.paused && clock.kind != WearActivityClock.Kind.START) {
                activity.actions.chunked(2).forEachIndexed { row, pair ->
                    ButtonRow {
                        pair.forEach { action ->
                            val main = row == 0
                            ActivityButton(
                                action.label,
                                if (main) color else ActivityGrey,
                                if (main) Color.Black else Color.White,
                                Modifier.weight(1f),
                            ) { onAction(action.id) }
                        }
                    }
                }
            }
            ActivityButton(
                stringResource(if (activity.paused) R.string.wear_activity_resume else R.string.wear_activity_pause),
                if (activity.paused) color else ActivityGrey,
                if (activity.paused) Color.Black else Color.White,
                Modifier.fillMaxWidth(),
            ) { onAction(if (activity.paused) "resume" else "pause") }
            ActivityButton(stringResource(R.string.wear_activity_finish), ActivityGrey, Color.White, Modifier.fillMaxWidth()) {
                confirming = true
            }
        }
    }
}

/** Vibre quand un décompte arrive à zéro, une fois ; rien si l'écran s'ouvre déjà à zéro. */
@Composable
private fun CountdownBuzz(activity: WearActivity, clock: WearActivityClock) {
    val context = LocalContext.current
    val counting = clock.kind != WearActivityClock.Kind.ELAPSED && clock.seconds > 0
    val target = if (clock.kind == WearActivityClock.Kind.START) 0L else activity.countdownEndMs
    var armed by remember(activity.sessionId) { mutableStateOf<Long?>(null) }
    LaunchedEffect(counting, target) {
        val previous = armed
        armed = if (counting) target else null
        val reached = previous != null && activity.activeMs(System.currentTimeMillis()) >= previous
        if (reached) WearHaptics.pulseRestComplete(context.applicationContext)
    }
}

@Composable
private fun ActivityText(text: String, color: Color, size: TextUnit, weight: FontWeight = FontWeight.Medium) {
    Text(
        text = text,
        modifier = Modifier.fillMaxWidth(),
        color = color,
        fontSize = size,
        fontWeight = weight,
        textAlign = TextAlign.Center,
        maxLines = 3,
        overflow = TextOverflow.Ellipsis,
    )
}

@Composable
private fun ButtonRow(content: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        content = content,
    )
}

@Composable
private fun ActivityButton(
    label: String,
    background: Color,
    foreground: Color,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    val view = LocalView.current
    Box(
        modifier = modifier
            .heightIn(min = 48.dp)
            .clip(RoundedCornerShape(24.dp))
            .background(background)
            .clickable(role = Role.Button) {
                view.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                onClick()
            }
            .padding(horizontal = 8.dp, vertical = 6.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            color = foreground,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            textAlign = TextAlign.Center,
            maxLines = 3,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
