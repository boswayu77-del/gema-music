package com.gemamusic.dynamicisland.service

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.cache.ContentMetadata
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import java.io.File

/**
 * Cache audio di disk (bukan cacheDir, jadi tidak dibersihkan sistem). Kunci cache = id lagu,
 * bukan URL, karena URL stream YouTube berubah-ubah / kedaluwarsa.
 * Lagu yang sudah terputar penuh bisa diputar lagi tanpa internet.
 */
@OptIn(UnstableApi::class)
object GemaAudioCache {
    private const val MAX_BYTES = 2L * 1024 * 1024 * 1024 // 2 GB, LRU

    @Volatile
    private var cache: SimpleCache? = null

    fun get(context: Context): SimpleCache {
        cache?.let { return it }
        synchronized(this) {
            cache?.let { return it }
            val app = context.applicationContext
            val created = SimpleCache(
                File(app.filesDir, "gema_audio_cache"),
                LeastRecentlyUsedCacheEvictor(MAX_BYTES),
                StandaloneDatabaseProvider(app)
            )
            cache = created
            return created
        }
    }

    fun isFullyCached(context: Context, key: String): Boolean {
        return try {
            val c = get(context)
            val len = ContentMetadata.getContentLength(c.getContentMetadata(key))
            len > 0 && c.isCached(key, 0, len)
        } catch (_: Exception) {
            false
        }
    }

    fun remove(context: Context, key: String) {
        try {
            get(context).removeResource(key)
        } catch (_: Exception) {
        }
    }

    fun sizeBytes(context: Context): Long = try {
        get(context).cacheSpace
    } catch (_: Exception) {
        0L
    }

    fun clearAll(context: Context) {
        try {
            val c = get(context)
            c.keys.toList().forEach { c.removeResource(it) }
        } catch (_: Exception) {
        }
    }
}
