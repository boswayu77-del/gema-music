package com.gemamusic.dynamicisland

import android.app.Application
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.net.Uri
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.gemamusic.dynamicisland.model.GemaIslandModeKind
import com.gemamusic.dynamicisland.model.GemaLyricsData
import com.gemamusic.dynamicisland.model.GemaTrackData
import com.gemamusic.dynamicisland.overlay.GemaAppVisibility
import com.gemamusic.dynamicisland.overlay.GemaOverlayPrefs
import com.gemamusic.dynamicisland.service.GemaAudioCache
import com.gemamusic.dynamicisland.service.GemaPlaybackService
import io.flutter.embedding.engine.plugins.FlutterPlugin
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.util.concurrent.ConcurrentLinkedQueue

/**
 * Flutter <-> Kotlin Android Platform Channel plugin entry point.
 * Connects Dart's GemaPlayerController with GemaPlaybackService without
 * disrupting any existing Flutter project architecture.
 */
class GemaDynamicIslandPlayerPlugin :
    FlutterPlugin,
    MethodChannel.MethodCallHandler,
    EventChannel.StreamHandler {

    companion object {
        private const val METHOD_CHANNEL_NAME = "com.gemamusic.dynamicisland/methods"
        private const val EVENT_CHANNEL_NAME = "com.gemamusic.dynamicisland/events"
    }

    private lateinit var appContext: Context
    private lateinit var methodChannel: MethodChannel
    private lateinit var eventChannel: EventChannel

    private val mainHandler = Handler(Looper.getMainLooper())
    private val pendingCommands = ConcurrentLinkedQueue<(GemaPlaybackService) -> Unit>()

    private var eventSink: EventChannel.EventSink? = null
    private var playbackService: GemaPlaybackService? = null
    private var isServiceBound = false
    private var isBindingRequested = false

    private val stateObserver: (Map<String, Any?>) -> Unit = { payload ->
        mainHandler.post {
            eventSink?.success(payload)
        }
    }

    private val serviceConnection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, binder: IBinder?) {
            val localBinder = binder as? GemaPlaybackService.LocalBinder ?: return
            val service = localBinder.getService()
            playbackService = service
            isServiceBound = true
            isBindingRequested = false

            while (pendingCommands.isNotEmpty()) {
                pendingCommands.poll()?.invoke(service)
            }
            stateObserver(service.buildStateMap())
        }

        override fun onServiceDisconnected(name: ComponentName?) {
            playbackService = null
            isServiceBound = false
            isBindingRequested = false
        }
    }

    override fun onAttachedToEngine(binding: FlutterPlugin.FlutterPluginBinding) {
        appContext = binding.applicationContext
        // Pantau visibilitas aplikasi lebih awal (sebelum Activity started) agar overlay akurat.
        (appContext as? Application)?.let { GemaAppVisibility.register(it) }
        methodChannel = MethodChannel(binding.binaryMessenger, METHOD_CHANNEL_NAME)
        eventChannel = EventChannel(binding.binaryMessenger, EVENT_CHANNEL_NAME)

        methodChannel.setMethodCallHandler(this)
        eventChannel.setStreamHandler(this)
        GemaPlaybackService.addStateListener(stateObserver)

        // Attach immediately if service is already playing in background
        GemaPlaybackService.activeInstance?.let { existing ->
            playbackService = existing
            bindPlaybackService(startForeground = false)
        }
    }

    override fun onDetachedFromEngine(binding: FlutterPlugin.FlutterPluginBinding) {
        methodChannel.setMethodCallHandler(null)
        eventChannel.setStreamHandler(null)
        GemaPlaybackService.removeStateListener(stateObserver)
        eventSink = null

        if (isServiceBound) {
            try {
                appContext.unbindService(serviceConnection)
            } catch (_: IllegalArgumentException) {
                // Service was already unbound
            }
            isServiceBound = false
        }
        playbackService = null
        pendingCommands.clear()
    }

    override fun onListen(arguments: Any?, events: EventChannel.EventSink?) {
        eventSink = events
        val active = playbackService ?: GemaPlaybackService.activeInstance
        if (active != null) {
            stateObserver(active.buildStateMap())
        } else {
            stateObserver(emptyStateMap())
        }
    }

    override fun onCancel(arguments: Any?) {
        eventSink = null
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "setQueue" -> {
                val rawTracks = (call.argument<List<*>>("tracks") ?: emptyList<Any>())
                    .mapNotNull { it as? Map<*, *> }
                val tracks = rawTracks.mapNotNull { GemaTrackData.fromMap(it) }
                val initialIndex = call.argument<Int>("initialIndex") ?: 0
                val autoPlay = call.argument<Boolean>("autoPlay") ?: true
                withService(startForeground = true) { service ->
                    service.setQueue(tracks, initialIndex, autoPlay)
                }
                result.success(null)
            }

            "play" -> {
                withService(startForeground = true) { it.play() }
                result.success(null)
            }

            "pause" -> {
                withService(startForeground = false) { it.pause() }
                result.success(null)
            }

            "togglePlayPause" -> {
                withService(startForeground = true) { it.togglePlayPause() }
                result.success(null)
            }

            "next" -> {
                withService(startForeground = false) { it.next() }
                result.success(null)
            }

            "previous" -> {
                withService(startForeground = false) { it.previous() }
                result.success(null)
            }

            "seekTo" -> {
                val posMs = call.argument<Number>("positionMs")?.toLong() ?: 0L
                withService(startForeground = false) { it.seekTo(posMs) }
                result.success(null)
            }

            "skipToIndex" -> {
                val idx = call.argument<Int>("index") ?: 0
                withService(startForeground = true) { it.skipToIndex(idx) }
                result.success(null)
            }

            "setPlaybackSpeed" -> {
                val speed = call.argument<Number>("speed")?.toFloat() ?: 1.0f
                withService(startForeground = false) { it.setPlaybackSpeed(speed) }
                result.success(null)
            }

            "setRepeatMode" -> {
                val mode = call.argument<Int>("mode") ?: 0
                withService(startForeground = false) { it.setRepeatMode(mode) }
                result.success(null)
            }

            "stop" -> {
                (playbackService ?: GemaPlaybackService.activeInstance)?.stopPlaybackAndService()
                result.success(null)
            }

            "setLyrics" -> {
                val data = GemaLyricsData.fromMap(call.arguments as? Map<*, *> ?: emptyMap<String, Any>())
                // Jangan menghidupkan service hanya demi lirik; tunda bila sedang proses bind.
                val svc = playbackService ?: GemaPlaybackService.activeInstance
                if (svc != null) {
                    svc.setLyrics(data)
                } else if (isBindingRequested) {
                    pendingCommands.add { it.setLyrics(data) }
                }
                result.success(null)
            }

            "setLyricOffset" -> {
                val off = call.argument<Number>("offsetSec")?.toDouble() ?: 0.0
                (playbackService ?: GemaPlaybackService.activeInstance)?.setLyricOffset(off)
                result.success(null)
            }

            "setIslandMode" -> {
                val mode = GemaIslandModeKind.fromKey(call.argument<String>("mode"))
                // Simpan langsung agar tetap benar walau service belum hidup.
                com.gemamusic.dynamicisland.overlay.GemaOverlayPrefs.setMode(appContext, mode.key)
                (playbackService ?: GemaPlaybackService.activeInstance)
                    ?.applyIslandMode(mode, fromFlutter = true)
                result.success(null)
            }

            "getIslandMode" -> {
                result.success(com.gemamusic.dynamicisland.overlay.GemaOverlayPrefs.mode(appContext))
            }

            "overlayStatus" -> {
                result.success(overlayStatusMap())
            }

            "setOverlayEnabled" -> {
                val enabled = call.argument<Boolean>("enabled") ?: true
                GemaOverlayPrefs.setEnabled(appContext, enabled)
                GemaPlaybackService.activeInstance?.refreshOverlay()
                result.success(overlayStatusMap())
            }

            "requestOverlayPermission" -> {
                if (!GemaOverlayPrefs.canDraw(appContext)) {
                    try {
                        val intent = Intent(
                            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:${appContext.packageName}")
                        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        appContext.startActivity(intent)
                    } catch (_: Exception) {
                    }
                }
                result.success(overlayStatusMap())
            }

            "cachedIds" -> {
                val ids = call.argument<List<String>>("ids") ?: emptyList()
                result.success(ids.filter { GemaAudioCache.isFullyCached(appContext, it) })
            }

            "removeCache" -> {
                val id = call.argument<String>("id")
                if (id != null) GemaAudioCache.remove(appContext, id)
                GemaPlaybackService.activeInstance?.forgetCached(id)
                result.success(null)
            }

            "clearCache" -> {
                GemaAudioCache.clearAll(appContext)
                GemaPlaybackService.activeInstance?.forgetCached(null)
                result.success(null)
            }

            "filesDir" -> {
                result.success(appContext.filesDir.absolutePath)
            }

            "cacheSize" -> {
                result.success(GemaAudioCache.sizeBytes(appContext))
            }

            "getState" -> {
                val service = playbackService ?: GemaPlaybackService.activeInstance
                result.success(service?.buildStateMap() ?: emptyStateMap())
            }

            else -> result.notImplemented()
        }
    }

    private fun withService(startForeground: Boolean, block: (GemaPlaybackService) -> Unit) {
        val ready = playbackService ?: GemaPlaybackService.activeInstance
        if (ready != null) {
            playbackService = ready
            block(ready)
            return
        }
        pendingCommands.add(block)
        bindPlaybackService(startForeground = startForeground)
    }

    private fun bindPlaybackService(startForeground: Boolean) {
        val intent = Intent(appContext, GemaPlaybackService::class.java)
        if (startForeground) {
            ContextCompat.startForegroundService(appContext, intent)
        }
        if (!isServiceBound && !isBindingRequested) {
            isBindingRequested = true
            appContext.bindService(intent, serviceConnection, Context.BIND_AUTO_CREATE)
        }
    }

    private fun overlayStatusMap(): Map<String, Any?> = mapOf(
        "enabled" to GemaOverlayPrefs.isEnabled(appContext),
        "granted" to GemaOverlayPrefs.canDraw(appContext)
    )

    private fun emptyStateMap(): Map<String, Any?> = mapOf(
        "currentTrack" to null,
        "isPlaying" to false,
        "status" to "idle",
        "positionMs" to 0L,
        "bufferedPositionMs" to 0L,
        "durationMs" to 0L,
        "currentIndex" to -1,
        "queueLength" to 0,
        "hasNext" to false,
        "hasPrevious" to false,
        "errorMessage" to null
    )
}
