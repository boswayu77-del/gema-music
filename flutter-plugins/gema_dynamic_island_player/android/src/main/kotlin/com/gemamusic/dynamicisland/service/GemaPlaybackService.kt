package com.gemamusic.dynamicisland.service

import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.os.Binder
import android.os.Build
import android.os.IBinder
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import com.gemamusic.dynamicisland.model.GemaTrackData
import com.gemamusic.dynamicisland.model.GemaIslandModeKind
import com.gemamusic.dynamicisland.model.GemaLyricsData
import com.gemamusic.dynamicisland.overlay.GemaAppVisibility
import com.gemamusic.dynamicisland.overlay.GemaIslandOverlay
import com.gemamusic.dynamicisland.overlay.GemaOverlayPrefs
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.concurrent.CopyOnWriteArraySet

/**
 * Android Foreground Playback Service powering background audio playback,
 * MediaSessionCompat lock-screen integration, Notification MediaStyle controls,
 * and battery-friendly real-time state updates to Flutter.
 */
class GemaPlaybackService : Service() {

    inner class LocalBinder : Binder() {
        fun getService(): GemaPlaybackService = this@GemaPlaybackService
    }

    companion object {
        @Volatile
        var activeInstance: GemaPlaybackService? = null
            private set

        private val stateListeners = CopyOnWriteArraySet<(Map<String, Any?>) -> Unit>()

        fun addStateListener(listener: (Map<String, Any?>) -> Unit) {
            stateListeners.add(listener)
            activeInstance?.let { listener(it.buildStateMap()) }
        }

        fun removeStateListener(listener: (Map<String, Any?>) -> Unit) {
            stateListeners.remove(listener)
        }

        /** Meneruskan perintah (next/previous) ke Flutter bila antrean dikelola di sisi Dart. */
        fun emitCommand(name: String) {
            val payload = mapOf<String, Any?>("command" to name)
            stateListeners.forEach { listener -> listener(payload) }
        }
    }

    private val binder = LocalBinder()
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private lateinit var player: ExoPlayer
    private lateinit var mediaSession: MediaSessionCompat
    private lateinit var notificationManager: GemaMediaNotificationManager

    private val queue: MutableList<GemaTrackData> = mutableListOf()
    private var lastErrorMessage: String? = null
    private var isForegroundActive = false
    private var progressTickerJob: Job? = null
    private var overlay: GemaIslandOverlay? = null

    // ---- Lirik & mode (dikirim dari Flutter, dipakai overlay + notifikasi) ----
    private var lyrics: GemaLyricsData? = null
    private var islandMode = GemaIslandModeKind.PLAYER
    private var lastArtwork: Bitmap? = null
    private var lastShownLyric: String? = null
    private val visibilityListener: () -> Unit = { refreshOverlay() }

    @OptIn(UnstableApi::class)
    override fun onCreate() {
        super.onCreate()
        activeInstance = this

        val audioAttributes = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        val httpDataSourceFactory = DefaultHttpDataSource.Factory()
            .setUserAgent("com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip")
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(15_000)
            .setReadTimeoutMs(15_000)

        // Semua audio lewat cache disk: lagu yang sudah terdengar penuh bisa diputar offline.
        val cacheDataSourceFactory = CacheDataSource.Factory()
            .setCache(GemaAudioCache.get(this))
            .setUpstreamDataSourceFactory(httpDataSourceFactory)
            .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)

        player = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(cacheDataSourceFactory))
            .setAudioAttributes(audioAttributes, true) // Automatic Android Audio Focus
            .setHandleAudioBecomingNoisy(true) // Auto-pause on headphone disconnect
            .build()

        mediaSession = MediaSessionCompat(this, "GemaDynamicIslandSession").apply {
            setCallback(mediaSessionCallback)
            isActive = true
        }

        notificationManager = GemaMediaNotificationManager(this, mediaSession, serviceScope)
        islandMode = GemaIslandModeKind.fromKey(GemaOverlayPrefs.mode(this))

        overlay = GemaIslandOverlay(this, object : GemaIslandOverlay.Actions {
            override fun onTogglePlayPause() = togglePlayPause()
            override fun onNext() = next()
            override fun onPrevious() = previous()
            override fun onSeek(positionMs: Long) = seekTo(positionMs)
            override fun onModeChanged(mode: GemaIslandModeKind) = applyIslandMode(mode, fromFlutter = false)
        })
        GemaAppVisibility.addListener(visibilityListener)

        player.addListener(playerListener)
        publishPlaybackState()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            GemaMediaNotificationManager.ACTION_PLAY -> play()
            GemaMediaNotificationManager.ACTION_PAUSE -> pause()
            GemaMediaNotificationManager.ACTION_NEXT -> next()
            GemaMediaNotificationManager.ACTION_PREVIOUS -> previous()
            GemaMediaNotificationManager.ACTION_STOP -> stopPlaybackAndService()
            GemaMediaNotificationManager.ACTION_MODE -> applyIslandMode(islandMode.next(), fromFlutter = false)
        }
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder = binder

    override fun onTaskRemoved(rootIntent: Intent?) {
        if (!player.isPlaying) {
            stopPlaybackAndService()
        }
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        stopProgressTicker()
        GemaAppVisibility.removeListener(visibilityListener)
        overlay?.release()
        overlay = null
        activeInstance = null
        player.removeListener(playerListener)
        player.release()
        mediaSession.isActive = false
        mediaSession.release()
        notificationManager.cancelNotification()
        serviceScope.cancel()
        super.onDestroy()
    }

    fun setQueue(tracks: List<GemaTrackData>, initialIndex: Int, autoPlay: Boolean) {
        queue.clear()
        queue.addAll(tracks)
        lastErrorMessage = null

        if (queue.isEmpty()) {
            stopPlaybackAndService()
            return
        }

        val safeIndex = initialIndex.coerceIn(0, queue.lastIndex)
        val mediaItems = queue.map { track ->
            MediaItem.Builder()
                .setMediaId(track.id)
                .setUri(track.audioUrl)
                .setCustomCacheKey(track.id)
                .build()
        }

        player.setMediaItems(mediaItems, safeIndex, 0L)
        player.prepare()
        player.playWhenReady = autoPlay

        syncMediaSessionMetadata(currentTrack(), null)
        ensureForegroundNotification()
        publishPlaybackState()
    }

    fun play() {
        if (queue.isEmpty()) return
        lastErrorMessage = null
        if (player.playbackState == Player.STATE_ENDED) {
            player.seekTo(0L)
        }
        player.playWhenReady = true
        player.play()
        ensureForegroundNotification()
        publishPlaybackState()
    }

    fun pause() {
        player.pause()
        publishPlaybackState()
        updateNotificationOnly()
    }

    fun togglePlayPause() {
        if (player.isPlaying) pause() else play()
    }

    fun next() {
        if (player.hasNextMediaItem()) {
            player.seekToNextMediaItem()
            player.playWhenReady = true
            ensureForegroundNotification()
            publishPlaybackState()
        } else {
            // Antrean lengkap dikelola Flutter (resolve stream per lagu) -> minta Dart lanjut.
            emitCommand("next")
        }
    }

    fun previous() {
        if (player.currentPosition > 3500L) {
            player.seekTo(0L)
            publishPlaybackState()
        } else if (player.hasPreviousMediaItem()) {
            player.seekToPreviousMediaItem()
            player.playWhenReady = true
            publishPlaybackState()
        } else {
            emitCommand("previous")
        }
    }

    fun seekTo(positionMs: Long) {
        val duration = player.duration.takeIf { it > 0L } ?: Long.MAX_VALUE
        player.seekTo(positionMs.coerceIn(0L, duration))
        publishPlaybackState()
    }

    fun skipToIndex(index: Int) {
        if (index in queue.indices) {
            player.seekTo(index, 0L)
            player.playWhenReady = true
            ensureForegroundNotification()
            publishPlaybackState()
        }
    }

    fun setPlaybackSpeed(speed: Float) {
        player.setPlaybackSpeed(speed.coerceIn(0.5f, 2.0f))
        publishPlaybackState()
    }

    fun setRepeatMode(mode: Int) {
        player.repeatMode = when (mode) {
            1 -> Player.REPEAT_MODE_ALL
            2 -> Player.REPEAT_MODE_ONE
            else -> Player.REPEAT_MODE_OFF
        }
        publishPlaybackState()
    }

    fun stopPlaybackAndService() {
        stopProgressTicker()
        player.stop()
        player.clearMediaItems()
        queue.clear()
        lastErrorMessage = null
        if (isForegroundActive) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
            isForegroundActive = false
        }
        notificationManager.cancelNotification()
        publishPlaybackState()
        stopSelf()
    }

    // ---------------------------------------------------------------- lirik & mode

    /** Lirik aktif hanya bila milik lagu yang sedang diputar dan tidak kosong. */
    private fun activeLyrics(): GemaLyricsData? {
        val ly = lyrics ?: return null
        return if (!ly.isEmpty && ly.trackId == currentTrack()?.id) ly else null
    }

    /** Dari Flutter: lirik lagu (boleh kosong = hapus). */
    fun setLyrics(data: GemaLyricsData?) {
        lyrics = data
        lastShownLyric = null
        refreshLyricSurface(force = true)
        refreshOverlay()
    }

    fun setLyricOffset(offsetSec: Double) {
        lyrics?.offsetSec = offsetSec
    }

    /**
     * Ganti mode island. [fromFlutter] = true bila perintah datang dari Dart
     * (tidak perlu dikabari balik); selain itu Dart diberi tahu supaya island di
     * dalam app ikut berganti & pilihan tersimpan.
     */
    fun applyIslandMode(mode: GemaIslandModeKind, fromFlutter: Boolean) {
        if (mode == islandMode && fromFlutter) return
        islandMode = mode
        GemaOverlayPrefs.setMode(this, mode.key)
        overlay?.setIslandMode(mode)
        if (!fromFlutter) emitCommand("islandMode:${mode.key}")
        lastShownLyric = null
        refreshLyricSurface(force = true)
    }

    private fun modeLabel(m: GemaIslandModeKind) = when (m) {
        GemaIslandModeKind.PLAYER -> "Pemutar"
        GemaIslandModeKind.LYRICS -> "Lirik"
        GemaIslandModeKind.KARAOKE -> "Karaoke"
    }

    /** Baris lirik yang ditampilkan di kartu media / notifikasi (null di mode Pemutar). */
    private fun currentLyricLine(): String? {
        if (islandMode == GemaIslandModeKind.PLAYER) return null
        val ly = activeLyrics() ?: return null
        val idx = ly.indexAt(ly.effectiveSec(player.currentPosition))
        if (idx < 0) return null
        val line = ly.lines[idx]
        return if (line.isBlank) "♪" else line.text.trim()
    }

    /**
     * Perbarui kartu media (layar kunci / panel notifikasi): artis diganti baris lirik
     * saat mode Lirik/Karaoke, plus tombol ganti mode. Hanya bila baris berganti
     * (bukan tiap tick) agar notifikasi tidak berkedip.
     */
    private fun refreshLyricSurface(force: Boolean = false) {
        val line = currentLyricLine()
        val label = if (activeLyrics() != null) modeLabel(islandMode) else null
        if (!force && line == lastShownLyric && label == notificationManager.modeLabel) return
        lastShownLyric = line
        notificationManager.lyricLine = line
        notificationManager.modeLabel = label
        syncMediaSessionMetadata(currentTrack(), lastArtwork)
        syncMediaSessionPlaybackState()
        if (isForegroundActive) updateNotificationOnly()
    }

    fun buildStateMap(): Map<String, Any?> {
        val current = currentTrack()
        val durationMs = when {
            player.duration > 0L && player.duration != C.TIME_UNSET -> player.duration
            current?.durationMs != null -> current.durationMs
            else -> 0L
        }
        val status = when {
            lastErrorMessage != null -> "error"
            player.playbackState == Player.STATE_BUFFERING -> "buffering"
            player.playbackState == Player.STATE_READY -> "ready"
            player.playbackState == Player.STATE_ENDED -> "completed"
            else -> "idle"
        }

        return mapOf(
            "currentTrack" to current?.toMap(),
            "isPlaying" to player.isPlaying,
            "status" to status,
            "positionMs" to player.currentPosition.coerceAtLeast(0L),
            "bufferedPositionMs" to player.bufferedPosition.coerceAtLeast(0L),
            "durationMs" to durationMs,
            "currentIndex" to if (queue.isEmpty()) -1 else player.currentMediaItemIndex,
            "queueLength" to queue.size,
            "hasNext" to player.hasNextMediaItem(),
            "hasPrevious" to (player.hasPreviousMediaItem() || player.currentPosition > 3500L),
            "errorMessage" to lastErrorMessage
        )
    }

    private fun currentTrack(): GemaTrackData? {
        val idx = player.currentMediaItemIndex
        return if (idx in queue.indices) queue[idx] else null
    }

    private fun ensureForegroundNotification() {
        val track = currentTrack()
        val notification = notificationManager.updateNotification(
            track = track,
            isPlaying = player.isPlaying || player.playWhenReady,
            onArtworkDecoded = { bitmap ->
                syncMediaSessionMetadata(currentTrack(), bitmap)
            }
        )
        if (!isForegroundActive) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    GemaMediaNotificationManager.NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                )
            } else {
                startForeground(GemaMediaNotificationManager.NOTIFICATION_ID, notification)
            }
            isForegroundActive = true
        }
    }

    private fun updateNotificationOnly() {
        if (!isForegroundActive) return
        val track = currentTrack()
        notificationManager.updateNotification(
            track = track,
            isPlaying = player.isPlaying,
            onArtworkDecoded = { bitmap ->
                syncMediaSessionMetadata(currentTrack(), bitmap)
            }
        )
    }

    private fun syncMediaSessionMetadata(track: GemaTrackData?, artworkBitmap: Bitmap?) {
        if (artworkBitmap != null) lastArtwork = artworkBitmap
        val art = artworkBitmap ?: lastArtwork
        val duration = player.duration.takeIf { it > 0L && it != C.TIME_UNSET }
            ?: track?.durationMs
            ?: 0L

        val metaBuilder = MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, track?.id ?: "")
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, track?.title ?: "Gema Music")
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, lastShownLyric ?: track?.artist ?: "")
            .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, lastShownLyric ?: track?.artist ?: "")
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, track?.album ?: "Gema Music")
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, duration)

        if (!track?.artworkUrl.isNullOrBlank()) {
            metaBuilder.putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, track?.artworkUrl)
        }
        if (art != null) {
            metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, art)
        }

        mediaSession.setMetadata(metaBuilder.build())
    }

    private fun syncMediaSessionPlaybackState() {
        val sessionState = when {
            lastErrorMessage != null -> PlaybackStateCompat.STATE_ERROR
            player.playbackState == Player.STATE_BUFFERING -> PlaybackStateCompat.STATE_BUFFERING
            player.isPlaying -> PlaybackStateCompat.STATE_PLAYING
            player.playbackState == Player.STATE_READY -> PlaybackStateCompat.STATE_PAUSED
            player.playbackState == Player.STATE_ENDED -> PlaybackStateCompat.STATE_STOPPED
            else -> PlaybackStateCompat.STATE_NONE
        }

        val actions = PlaybackStateCompat.ACTION_PLAY or
            PlaybackStateCompat.ACTION_PAUSE or
            PlaybackStateCompat.ACTION_PLAY_PAUSE or
            PlaybackStateCompat.ACTION_SEEK_TO or
            PlaybackStateCompat.ACTION_STOP or
            (if (player.hasNextMediaItem()) PlaybackStateCompat.ACTION_SKIP_TO_NEXT else 0L) or
            PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS

        val stateBuilder = PlaybackStateCompat.Builder()
            .setActions(actions)
            .setState(
                sessionState,
                player.currentPosition.coerceAtLeast(0L),
                if (player.isPlaying) 1.0f else 0.0f
            )
        if (activeLyrics() != null) {
            stateBuilder.addCustomAction(
                PlaybackStateCompat.CustomAction.Builder(
                    GemaMediaNotificationManager.ACTION_MODE,
                    "Mode: ${modeLabel(islandMode)}",
                    com.gemamusic.dynamicisland.R.drawable.gema_ic_mode
                ).build()
            )
        }

        mediaSession.setPlaybackState(stateBuilder.build())
    }

    private fun publishPlaybackState() {
        syncMediaSessionPlaybackState()
        val payload = buildStateMap()
        stateListeners.forEach { listener -> listener(payload) }
        refreshOverlay(payload)
    }

    /** Tick progres ringan: tanpa menyentuh MediaSession (hemat CPU & baterai). */
    private val reportedCached = HashSet<String>()

    fun forgetCached(id: String?) {
        if (id == null) reportedCached.clear() else reportedCached.remove(id)
    }

    /** Bila lagu aktif sudah tersimpan penuh di cache, kabari Dart (jadi "Tersedia offline"). */
    private fun maybeReportCached(force: Boolean = false) {
        val id = currentTrack()?.id ?: return
        if (id in reportedCached) return
        val dur = player.duration
        if (!force && (dur <= 0L || player.currentPosition < dur * 0.8)) return
        if (GemaAudioCache.isFullyCached(this, id)) {
            reportedCached.add(id)
            emitCommand("cached:$id")
        }
    }

    private fun publishProgressTick() {
        maybeReportCached()
        refreshLyricSurface()
        val payload = buildStateMap()
        stateListeners.forEach { listener -> listener(payload) }
        refreshOverlay(payload)
    }

    /** Menampilkan / menyembunyikan Dynamic Island melayang sesuai kondisi saat ini. */
    fun refreshOverlay(snapshot: Map<String, Any?>? = null) {
        val island = overlay ?: return
        val track = currentTrack()
        // Jalur cepat untuk tick progres: tidak perlu cek izin lagi saat island sudah tampil.
        val shouldShow = track != null && !GemaAppVisibility.isForeground &&
            (island.isShowing && snapshot != null ||
                GemaOverlayPrefs.isEnabled(this) && GemaOverlayPrefs.canDraw(this))
        if (!shouldShow) {
            if (island.isShowing) island.hide()
            return
        }
        if (!island.isShowing) island.show()
        island.setIslandMode(islandMode)
        island.setLyrics(activeLyrics())
        val state = snapshot ?: buildStateMap()
        island.update(
            title = track!!.title,
            artist = track.artist,
            artworkUrl = track.artworkUrl,
            isPlaying = state["isPlaying"] as? Boolean ?: false,
            isBuffering = state["status"] == "buffering",
            positionMs = (state["positionMs"] as? Number)?.toLong() ?: 0L,
            durationMs = (state["durationMs"] as? Number)?.toLong() ?: 0L,
            speed = player.playbackParameters.speed
        )
    }


    // Battery-efficient ticker: emits progress every 500ms only while audio is actively playing
    private fun startProgressTicker() {
        if (progressTickerJob?.isActive == true) return
        progressTickerJob = serviceScope.launch {
            while (isActive && player.isPlaying) {
                publishProgressTick()
                delay(500L)
            }
        }
    }

    private fun stopProgressTicker() {
        progressTickerJob?.cancel()
        progressTickerJob = null
    }

    private val playerListener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            if (isPlaying) {
                startProgressTicker()
            } else {
                stopProgressTicker()
            }
            updateNotificationOnly()
            publishPlaybackState()
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            if (playbackState == Player.STATE_ENDED) maybeReportCached(force = true)
            if (playbackState == Player.STATE_READY) {
                syncMediaSessionMetadata(currentTrack(), null)
            }
            updateNotificationOnly()
            publishPlaybackState()
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            lastErrorMessage = null
            lastShownLyric = null
            notificationManager.lyricLine = null
            notificationManager.modeLabel = null
            syncMediaSessionMetadata(currentTrack(), null)
            updateNotificationOnly()
            publishPlaybackState()
        }

        override fun onPlayerError(error: PlaybackException) {
            lastErrorMessage = error.localizedMessage ?: "Gagal memutar audio."
            stopProgressTicker()
            updateNotificationOnly()
            publishPlaybackState()
        }
    }

    private val mediaSessionCallback = object : MediaSessionCompat.Callback() {
        override fun onPlay() = play()
        override fun onPause() = pause()
        override fun onSkipToNext() = next()
        override fun onSkipToPrevious() = previous()
        override fun onSeekTo(pos: Long) = seekTo(pos)
        override fun onStop() = stopPlaybackAndService()
        override fun onCustomAction(action: String?, extras: android.os.Bundle?) {
            if (action == GemaMediaNotificationManager.ACTION_MODE) {
                applyIslandMode(islandMode.next(), fromFlutter = false)
            }
        }
    }
}
