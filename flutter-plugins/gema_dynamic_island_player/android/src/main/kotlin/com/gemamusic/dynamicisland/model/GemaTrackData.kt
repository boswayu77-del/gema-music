package com.gemamusic.dynamicisland.model

/**
 * Native Kotlin track representation serialized cleanly over Flutter Platform Channels.
 */
data class GemaTrackData(
    val id: String,
    val title: String,
    val artist: String,
    val audioUrl: String,
    val artworkUrl: String? = null,
    val album: String? = null,
    val durationMs: Long? = null
) {
    fun toMap(): Map<String, Any?> = mapOf(
        "id" to id,
        "title" to title,
        "artist" to artist,
        "audioUrl" to audioUrl,
        "artworkUrl" to artworkUrl,
        "album" to album,
        "durationMs" to durationMs
    )

    companion object {
        fun fromMap(map: Map<*, *>): GemaTrackData? {
            val audioUrl = map["audioUrl"]?.toString()?.trim().orEmpty()
            if (audioUrl.isEmpty()) return null
            val id = map["id"]?.toString()?.takeIf { it.isNotBlank() } ?: audioUrl
            val title = map["title"]?.toString()?.takeIf { it.isNotBlank() } ?: "Tanpa Judul"
            val artist = map["artist"]?.toString()?.takeIf { it.isNotBlank() } ?: "Gema Music"
            val artworkUrl = map["artworkUrl"]?.toString()?.takeIf { it.isNotBlank() }
            val album = map["album"]?.toString()?.takeIf { it.isNotBlank() }
            val durationMs = (map["durationMs"] as? Number)?.toLong()
            return GemaTrackData(
                id = id,
                title = title,
                artist = artist,
                audioUrl = audioUrl,
                artworkUrl = artworkUrl,
                album = album,
                durationMs = durationMs
            )
        }
    }
}
