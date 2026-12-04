package com.gemamusic.dynamicisland.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.support.v4.media.session.MediaSessionCompat
import android.util.LruCache
import androidx.core.app.NotificationCompat
import androidx.media.app.NotificationCompat as MediaNotificationCompat
import com.gemamusic.dynamicisland.model.GemaTrackData
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

/**
 * Manages the persistent Android Media Notification & Lock Screen Controls
 * powered by NotificationCompat.MediaStyle + MediaSessionCompat.
 */
class GemaMediaNotificationManager(
    private val context: Context,
    private val mediaSession: MediaSessionCompat,
    private val serviceScope: CoroutineScope
) {
    companion object {
        const val CHANNEL_ID = "gema_music_playback_channel"
        const val NOTIFICATION_ID = 42081

        const val ACTION_PLAY = "com.gemamusic.dynamicisland.action.PLAY"
        const val ACTION_PAUSE = "com.gemamusic.dynamicisland.action.PAUSE"
        const val ACTION_NEXT = "com.gemamusic.dynamicisland.action.NEXT"
        const val ACTION_PREVIOUS = "com.gemamusic.dynamicisland.action.PREVIOUS"
        const val ACTION_STOP = "com.gemamusic.dynamicisland.action.STOP"
        const val ACTION_MODE = "com.gemamusic.dynamicisland.action.MODE"
    }

    private val notificationManager =
        context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    // Lightweight 10-entry LRU artwork cache to prevent repeated network decodes
    private val artworkCache = object : LruCache<String, Bitmap>(10) {}
    private var artworkFetchJob: Job? = null

    /** Baris lirik aktif (tampil sebagai subjudul). Null = tampilkan artis seperti biasa. */
    @Volatile var lyricLine: String? = null

    /** Label mode saat ini; null = tombol ganti mode disembunyikan (lagu tanpa lirik). */
    @Volatile var modeLabel: String? = null

    init {
        ensureNotificationChannel()
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Pemutaran Gema Music",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Kontrol pemutaran musik aktif di layar kunci dan panel notifikasi."
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            notificationManager.createNotificationChannel(channel)
        }
    }

    fun buildNotification(
        track: GemaTrackData?,
        isPlaying: Boolean,
        largeIcon: Bitmap? = null
    ): Notification {
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val contentIntent = launchIntent?.let {
            it.flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            PendingIntent.getActivity(
                context,
                100,
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val prevAction = NotificationCompat.Action(
            android.R.drawable.ic_media_previous,
            "Sebelumnya",
            servicePendingIntent(ACTION_PREVIOUS, 101)
        )

        val playPauseAction = if (isPlaying) {
            NotificationCompat.Action(
                android.R.drawable.ic_media_pause,
                "Jeda",
                servicePendingIntent(ACTION_PAUSE, 102)
            )
        } else {
            NotificationCompat.Action(
                android.R.drawable.ic_media_play,
                "Putar",
                servicePendingIntent(ACTION_PLAY, 103)
            )
        }

        val nextAction = NotificationCompat.Action(
            android.R.drawable.ic_media_next,
            "Berikutnya",
            servicePendingIntent(ACTION_NEXT, 104)
        )

        val stopAction = NotificationCompat.Action(
            android.R.drawable.ic_menu_close_clear_cancel,
            "Hentikan",
            servicePendingIntent(ACTION_STOP, 105)
        )

        val mediaStyle = MediaNotificationCompat.MediaStyle()
            .setMediaSession(mediaSession.sessionToken)
            .setShowActionsInCompactView(0, 1, 2)
            .setShowCancelButton(true)
            .setCancelButtonIntent(servicePendingIntent(ACTION_STOP, 106))

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(track?.title ?: "Gema Music")
            .setContentText(lyricLine ?: track?.artist ?: "Siap memutar musik")
            .setSubText(if (lyricLine != null) track?.artist else (track?.album ?: "Gema Music"))
            .setContentIntent(contentIntent)
            .setDeleteIntent(servicePendingIntent(ACTION_STOP, 107))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setOngoing(isPlaying)
            .setShowWhen(false)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(prevAction)
            .addAction(playPauseAction)
            .addAction(nextAction)
            .addAction(stopAction)
            .setStyle(mediaStyle)

        modeLabel?.let { label ->
            builder.addAction(
                NotificationCompat.Action(
                    com.gemamusic.dynamicisland.R.drawable.gema_ic_mode,
                    "Mode: $label",
                    servicePendingIntent(ACTION_MODE, 108)
                )
            )
        }

        val cachedBitmap = largeIcon ?: track?.artworkUrl?.let { artworkCache.get(it) }
        if (cachedBitmap != null) {
            builder.setLargeIcon(cachedBitmap)
        }

        return builder.build()
    }

    fun updateNotification(
        track: GemaTrackData?,
        isPlaying: Boolean,
        onArtworkDecoded: ((Bitmap) -> Unit)? = null
    ): Notification {
        val url = track?.artworkUrl
        val cached = url?.let { artworkCache.get(it) }
        val notification = buildNotification(track, isPlaying, cached)
        notificationManager.notify(NOTIFICATION_ID, notification)

        if (!url.isNullOrBlank() && cached == null) {
            artworkFetchJob?.cancel()
            artworkFetchJob = serviceScope.launch {
                val bitmap = fetchDownsampledBitmap(url)
                if (bitmap != null) {
                    artworkCache.put(url, bitmap)
                    onArtworkDecoded?.invoke(bitmap)
                    val refreshed = buildNotification(track, isPlaying, bitmap)
                    notificationManager.notify(NOTIFICATION_ID, refreshed)
                }
            }
        }
        return notification
    }

    fun cancelNotification() {
        artworkFetchJob?.cancel()
        notificationManager.cancel(NOTIFICATION_ID)
    }

    private fun servicePendingIntent(action: String, requestCode: Int): PendingIntent {
        val intent = Intent(context, GemaPlaybackService::class.java).apply {
            this.action = action
        }
        return PendingIntent.getService(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private suspend fun fetchDownsampledBitmap(urlString: String): Bitmap? =
        withContext(Dispatchers.IO) {
            var connection: HttpURLConnection? = null
            try {
                val url = URL(urlString)
                connection = (url.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 5000
                    readTimeout = 5000
                    doInput = true
                    connect()
                }
                if (connection.responseCode != HttpURLConnection.HTTP_OK) return@withContext null
                val bytes = connection.inputStream.use { it.readBytes() }
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
                var sampleSize = 1
                while (bounds.outWidth / sampleSize > 320 || bounds.outHeight / sampleSize > 320) {
                    sampleSize *= 2
                }
                val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)
            } catch (_: Exception) {
                null
            } finally {
                connection?.disconnect()
            }
        }
}
