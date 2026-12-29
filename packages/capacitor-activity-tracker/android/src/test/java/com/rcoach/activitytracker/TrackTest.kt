package com.rcoach.activitytracker

import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.json.JSONObject

class TrackTest {
    private val config = TrackerConfig("s-1", "Course", 8.4, false, null, null, emptyList())

    /** 1 m vers le nord, en degrés. */
    private val degree = 1 / 111_195.08

    private fun TrackerSession.run(seconds: IntRange, speed: Double = 4.0): List<Cue> =
        seconds.flatMap { fix(it * 1_000L, 48.0 + it * speed * degree, 2.0, 5f) }

    @Test
    fun `memes resultats que le calcul de l'app`() {
        val files = File("../vectors").listFiles { file -> file.extension == "track" }!!.sorted()
        assertTrue(files.isNotEmpty())
        for (file in files) {
            val lines = file.readLines()
            val expected = lines.first().removePrefix("# ").split(' ').associate { it.split('=').let { (k, v) -> k to v } }
            val track = Track(expected.getValue("maxSpeed").toDouble())
            lines.drop(1).forEach(track::push)
            assertEquals(file.name, expected.getValue("meters").toDouble(), track.meters, 0.5)
            assertEquals(file.name, expected.getValue("gap").toDouble(), track.gapMeters, 0.5)
            assertEquals(file.name, expected.getValue("laps"), track.laps.joinToString("+"))
        }
    }

    @Test
    fun `vibre a chaque kilometre et a l'objectif, une seule fois`() {
        val session = TrackerSession(config.copy(goalMeters = 1_500)) {}
        session.setPaused(false, 0)
        assertEquals(listOf(Cue.KILOMETER, Cue.GOAL, Cue.KILOMETER), session.run(1..510))
    }

    @Test
    fun `enchaine les etapes en metres et en secondes`() {
        val written = mutableListOf<String>()
        val steps = listOf(TrackerStep("Vite", null, 400), TrackerStep("Récup", 60, null), TrackerStep("Vite", null, 400))
        val session = TrackerSession(config.copy(steps = steps)) { written.add(it) }
        session.setPaused(false, 0)
        session.run(1..150)
        assertEquals(1, session.stepIndex)
        session.run(151..170)
        assertEquals(2, session.stepIndex)
        session.run(171..280)
        assertNull(session.step)
        assertEquals(2, written.count { it.startsWith("E,") })
    }

    @Test
    fun `une pause ne compte ni metres ni temps`() {
        val session = TrackerSession(config) {}
        session.setPaused(false, 0)
        session.run(1..100)
        session.setPaused(true, 100_000, "n")
        val before = session.track.meters
        assertTrue(session.run(101..200).isEmpty())
        session.setPaused(false, 200_000)
        session.run(201..202)
        assertEquals(before, session.track.meters, 5.0)
        assertEquals(102.0, session.track.active(202_000), 0.01)
    }

    @Test
    fun `reprend un fichier sans revibrer et ignore une ligne coupee`() {
        val folder = Files.createTempDirectory("tracks").toFile()
        val files = TrackFiles(folder)
        val first = TrackerSession(config.copy(goalSeconds = 60)) { files.append("s-1", it) }
        first.setPaused(false, 0)
        first.run(1..300)
        File(folder, "s-1.track").appendText("F,301000,48.")
        val (text, next) = files.read("s-1", 0)
        assertTrue(text.endsWith("\n"))
        assertEquals("" to next, files.read("s-1", next))

        val second = TrackerSession(config.copy(goalSeconds = 60)) {}
        second.restore(files.lines("s-1").asSequence(), 301_000)
        assertEquals(first.track.meters, second.track.meters, 0.01)
        assertTrue(second.tick(302_000).isEmpty())
        files.clear()
        assertFalse(files.exists("s-1"))
    }

    @Test
    fun `montre la course au poignet et suit ses appuis`() {
        val written = mutableListOf<String>()
        val steps = listOf(TrackerStep("Vite 1 sur 2", null, 400), TrackerStep("Récup", 60, null))
        val session = TrackerSession(config.copy(steps = steps)) { written.add(it) }
        session.setPaused(false, 0)
        session.run(1..20)
        fun shown(now: Long) = JSONObject(WatchSnapshot.build(session, now)).also { assertTrue(it.isNull("sessionId")) }.getJSONObject("activity")
        assertEquals("Vite 1 sur 2", shown(20_000).getString("label"))
        assertEquals("step", shown(20_000).getJSONArray("actions").getJSONObject(0).getString("id"))

        session.command("step", 20_500)
        session.command("step", 21_000)
        assertEquals("Récup", shown(21_000).getString("label"))
        assertEquals(80_500, shown(21_000).getLong("countdownEndMs"))
        session.command("pause", 30_000)
        assertTrue(shown(40_000).isNull("runningSinceMs"))
        assertEquals(30_000, shown(40_000).getLong("elapsedMs"))
        session.command("finish", 50_000)
        session.setPaused(false, 60_000, "n")
        assertTrue(shown(60_000).getBoolean("finished"))
        assertEquals(listOf("E,20500", "P,30000,n"), written.filterNot { it.startsWith("F") || it.startsWith("R") })
    }

    @Test
    fun `affiche distance et allure sans changer a chaque seconde`() {
        val session = TrackerSession(config) {}
        session.setPaused(false, 0)
        // Loin d'un seuil d'arrondi : 4:04, affiché 4:05.
        session.run(1..300, 4.1)
        val activity = JSONObject(WatchSnapshot.build(session, 300_000)).getJSONObject("activity")
        assertEquals("1,20 km", activity.getString("value"))
        assertEquals("4:05 /km", activity.getString("label"))
        assertEquals("Km 1 en 4:05", activity.getString("detail"))
        assertEquals(WatchSnapshot.build(session, 300_000), WatchSnapshot.build(session, 302_000))
    }

    @Test(expected = IllegalArgumentException::class)
    fun `refuse un identifiant qui sort du dossier`() {
        TrackFiles(File("/tmp")).lines("../secret")
    }
}
