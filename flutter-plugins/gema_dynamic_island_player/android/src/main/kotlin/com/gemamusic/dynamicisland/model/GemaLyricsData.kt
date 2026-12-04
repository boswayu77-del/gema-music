package com.gemamusic.dynamicisland.model

import kotlin.math.max
import kotlin.math.min

/** Mode tampilan kartu island: sama dengan GemaIslandMode di sisi Dart. */
enum class GemaIslandModeKind(val key: String) {
    PLAYER("player"),
    LYRICS("lyrics"),
    KARAOKE("karaoke");

    fun next(reverse: Boolean = false): GemaIslandModeKind {
        val all = values()
        return all[(ordinal + if (reverse) all.size - 1 else 1) % all.size]
    }

    companion object {
        fun fromKey(key: String?): GemaIslandModeKind =
            values().firstOrNull { it.key == key } ?: PLAYER
    }
}

data class GemaLyricLine(
    val timeSec: Double,
    val text: String,
    val isInterlude: Boolean
) {
    val isBlank: Boolean get() = isInterlude || text.isBlank()
}

/**
 * Lirik satu lagu yang dikirim dari Flutter ke native, supaya island melayang
 * (overlay) & notifikasi tetap bisa menampilkan lirik walau app di latar belakang.
 */
class GemaLyricsData(
    val trackId: String,
    val lines: List<GemaLyricLine>,
    val synced: Boolean,
    @Volatile var offsetSec: Double
) {
    val isEmpty: Boolean get() = lines.isEmpty()

    /** Indeks baris aktif untuk waktu efektif [t] (detik), -1 bila belum mulai. */
    fun indexAt(t: Double): Int {
        var lo = 0
        var hi = lines.size - 1
        var ans = -1
        while (lo <= hi) {
            val mid = (lo + hi) ushr 1
            if (lines[mid].timeSec <= t) {
                ans = mid
                lo = mid + 1
            } else {
                hi = mid - 1
            }
        }
        return ans
    }

    /** Seberapa penuh baris [idx] terisi (0..1) — rumus sama dengan panel karaoke Dart. */
    fun fillFor(idx: Int, eff: Double): Float {
        if (idx < 0 || idx >= lines.size) return 0f
        val line = lines[idx]
        val nextStart = if (idx + 1 < lines.size) lines[idx + 1].timeSec else line.timeSec + 5.0
        val span = max(0.4, nextStart - line.timeSec)
        val chars = line.text.trim().length
        val dur = max(0.5, min(span * 0.92, max(1.4, chars * 0.12)))
        return ((eff - line.timeSec) / dur).coerceIn(0.0, 1.0).toFloat()
    }

    /** Waktu efektif = posisi + offset pengguna + sedikit lead agar terasa pas dengan suara. */
    fun effectiveSec(positionMs: Long): Double = positionMs / 1000.0 + offsetSec + LEAD

    companion object {
        const val LEAD = 0.28

        fun fromMap(map: Map<*, *>): GemaLyricsData? {
            val id = map["trackId"]?.toString()?.takeIf { it.isNotBlank() } ?: return null
            val rawLines = map["lines"] as? List<*> ?: return null
            val lines = rawLines.mapNotNull { raw ->
                val m = raw as? Map<*, *> ?: return@mapNotNull null
                val t = (m["t"] as? Number)?.toDouble() ?: return@mapNotNull null
                GemaLyricLine(
                    timeSec = t,
                    text = m["text"]?.toString().orEmpty(),
                    isInterlude = m["interlude"] == true
                )
            }.sortedBy { it.timeSec }
            return GemaLyricsData(
                trackId = id,
                lines = lines,
                synced = map["synced"] != false,
                offsetSec = (map["offsetSec"] as? Number)?.toDouble() ?: 0.0
            )
        }
    }
}
