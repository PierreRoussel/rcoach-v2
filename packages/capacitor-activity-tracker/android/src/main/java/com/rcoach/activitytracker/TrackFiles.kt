package com.rcoach.activitytracker

import java.io.File
import java.io.RandomAccessFile

/**
 * Un fichier par séance, dans le dossier privé exclu des sauvegardes. Une ligne par événement :
 * `R,ms` départ ou reprise, `P,ms` pause, `F,ms,lat,lng,précision` point, `E,ms` étape finie.
 */
class TrackFiles(private val folder: File) {
    private fun file(id: String): File {
        require(isSafe(id)) { "identifiant refusé" }
        return File(folder, "$id.track")
    }

    fun append(id: String, line: String) {
        folder.mkdirs()
        file(id).appendText("$line\n")
    }

    fun lines(id: String): List<String> = file(id).takeIf { it.exists() }?.readLines() ?: emptyList()

    /** Lignes complètes à partir de `from` (octets), et où reprendre la prochaine fois. */
    fun read(id: String, from: Long): Pair<String, Long> {
        val file = file(id)
        if (!file.exists()) return "" to 0
        RandomAccessFile(file, "r").use { input ->
            val start = from.coerceIn(0, input.length())
            input.seek(start)
            val bytes = ByteArray((input.length() - start).toInt())
            input.readFully(bytes)
            val end = bytes.indexOfLast { it == '\n'.code.toByte() } + 1
            return String(bytes, 0, end, Charsets.UTF_8) to start + end
        }
    }

    fun exists(id: String) = file(id).exists()

    fun delete(id: String) {
        file(id).delete()
    }

    fun clear() {
        folder.deleteRecursively()
    }

    companion object {
        fun isSafe(id: String) = Regex("[A-Za-z0-9-]{1,64}").matches(id)
    }
}
