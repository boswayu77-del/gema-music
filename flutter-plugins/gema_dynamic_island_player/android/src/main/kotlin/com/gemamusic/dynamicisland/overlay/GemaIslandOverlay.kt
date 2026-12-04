package com.gemamusic.dynamicisland.overlay

import android.animation.ValueAnimator
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import android.view.Gravity
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.view.animation.OvershootInterpolator
import com.gemamusic.dynamicisland.model.GemaIslandModeKind
import com.gemamusic.dynamicisland.model.GemaLyricsData
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Dynamic Island melayang (system overlay) yang tampil di atas aplikasi lain.
 * Dikelola oleh GemaPlaybackService: muncul otomatis saat aplikasi masuk latar belakang
 * dan musik sedang aktif. Bisa digeser, di-tap untuk membuka kontrol, dan di-seek.
 *
 * Butuh izin "Tampil di atas aplikasi lain" (SYSTEM_ALERT_WINDOW).
 */
class GemaIslandOverlay(
    context: Context,
    private val actions: Actions
) {
    interface Actions {
        fun onTogglePlayPause()
        fun onNext()
        fun onPrevious()
        fun onSeek(positionMs: Long)
        fun onModeChanged(mode: GemaIslandModeKind)
    }

    private val appContext = context.applicationContext
    private val windowManager = appContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val mainHandler = Handler(Looper.getMainLooper())
    private val density = appContext.resources.displayMetrics.density

    private var view: GemaIslandView? = null
    private var params: WindowManager.LayoutParams? = null
    private var animator: ValueAnimator? = null
    private var expanded = false

    /** 0 = bubble bulat, 1 = pil, 2 = kartu penuh. */
    private var mode = MODE_PILL
    private var shape = 1f

    private companion object {
        const val MODE_BUBBLE = 0
        const val MODE_PILL = 1
        const val MODE_EXPANDED = 2
    }

    private var islandMode = GemaIslandModeKind.PLAYER
    private var lyrics: GemaLyricsData? = null

    /** Dipanggil service saat mode berubah (dari app / notifikasi). */
    fun setIslandMode(m: GemaIslandModeKind) {
        islandMode = m
        view?.islandMode = m
    }

    /** Lirik untuk lagu aktif (null = tanpa lirik -> hanya mode Pemutar). */
    fun setLyrics(data: GemaLyricsData?) {
        val changed = lyrics !== data
        lyrics = data
        val v = view ?: return
        v.lyrics = data
        // Tinggi kartu bergantung ada/tidaknya lirik.
        if (changed && mode == MODE_EXPANDED) applyLayout(shape)
    }

    private var artworkUrl: String? = null
    private val artworkCache = object : LruCache<String, Bitmap>(6) {}
    private val ioExecutor = Executors.newSingleThreadExecutor()

    private val autoCollapse = Runnable { if (mode == MODE_EXPANDED) setMode(MODE_PILL) }

    val isShowing: Boolean
        get() = view != null

    private fun dp(v: Float) = (v * density).toInt()

    private fun screenWidth() = appContext.resources.displayMetrics.widthPixels

    private fun statusBarHeight(): Int {
        val id = appContext.resources.getIdentifier("status_bar_height", "dimen", "android")
        return if (id > 0) appContext.resources.getDimensionPixelSize(id) else dp(24f)
    }

    private fun miniWidth() = min(dp(176f), (screenWidth() * 0.52f).toInt())
    private fun miniHeight() = dp(38f)
    private fun bubbleSize() = dp(40f)
    private fun expandedWidth() = min(dp(372f), screenWidth() - dp(20f))
    private fun expandedHeight() = if (view?.hasModes == true) dp(200f) else dp(172f)

    private val viewListener = object : GemaIslandView.Listener {
        override fun onTapBody() {
            // Bubble -> pil; pil -> kartu (bukan layar penuh).
            if (mode == MODE_BUBBLE) setMode(MODE_PILL) else if (mode == MODE_PILL) setMode(MODE_EXPANDED)
        }

        override fun onLongPressBody() {
            if (mode != MODE_EXPANDED) setMode(MODE_EXPANDED)
        }

        override fun onRequestMinimize() = setMode(MODE_BUBBLE)
        override fun onRequestCollapse() = setMode(MODE_PILL)
        override fun onTogglePlayPause() = actions.onTogglePlayPause()
        override fun onNext() = actions.onNext()
        override fun onPrevious() = actions.onPrevious()
        override fun onSeek(positionMs: Long) = actions.onSeek(positionMs)

        override fun onOpenApp() = openApp()

        override fun onSelectMode(mode: GemaIslandModeKind) {
            islandMode = mode
            view?.islandMode = mode
            actions.onModeChanged(mode)
        }

        override fun onCycleMode(reverse: Boolean) = onSelectMode(islandMode.next(reverse))

        override fun onDrag(dx: Float, dy: Float) {
            val p = params ?: return
            p.x += dx.toInt()
            p.y += dy.toInt()
            clampPosition(p)
            applyLayout()
        }

        override fun onDragEnd() {
            val p = params ?: return
            if (mode == MODE_BUBBLE) {
                // Bubble menempel ke tepi kiri / kanan terdekat dengan animasi halus.
                val maxX = max(0, (screenWidth() - p.width) / 2 - dp(6f))
                val target = if (p.x >= 0) maxX else -maxX
                snapX(p, target)
            } else {
                // Magnet halus ke tengah layar (posisi kamera) saat dilepas dekat tengah.
                if (abs(p.x) < dp(36f)) snapX(p, 0)
            }
            GemaOverlayPrefs.savePosition(appContext, p.x, p.y)
        }

        override fun onInteraction() {
            mainHandler.removeCallbacks(autoCollapse)
            if (mode == MODE_EXPANDED) mainHandler.postDelayed(autoCollapse, 6000L)
        }
    }

    private fun openApp() {
        val launch = appContext.packageManager.getLaunchIntentForPackage(appContext.packageName)
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            try {
                appContext.startActivity(launch)
            } catch (_: Exception) {
            }
        }
        if (mode == MODE_EXPANDED) setMode(MODE_PILL)
    }

    private var snapAnimator: ValueAnimator? = null

    private fun snapX(p: WindowManager.LayoutParams, target: Int) {
        if (p.x == target) return
        snapAnimator?.cancel()
        snapAnimator = ValueAnimator.ofInt(p.x, target).apply {
            duration = 240L
            interpolator = DecelerateInterpolator(1.8f)
            addUpdateListener {
                p.x = it.animatedValue as Int
                applyLayout(shape)
            }
            start()
        }
    }

    /** Pastikan overlay tampil. Aman dipanggil berulang. */
    fun show() {
        if (view != null) return
        if (!GemaOverlayPrefs.canDraw(appContext)) return

        val v = GemaIslandView(appContext, viewListener)
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
        val lp = WindowManager.LayoutParams(
            miniWidth(),
            miniHeight(),
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
            x = GemaOverlayPrefs.savedX(appContext)
            val savedY = GemaOverlayPrefs.savedY(appContext)
            y = if (savedY == GemaOverlayPrefs.UNSET) {
                max(dp(4f), (statusBarHeight() - miniHeight()) / 2 + dp(2f))
            } else savedY
        }
        clampPosition(lp)

        try {
            windowManager.addView(v, lp)
        } catch (_: Exception) {
            return
        }
        view = v
        params = lp
        expanded = false
        mode = MODE_PILL
        shape = 1f
        v.expandT = 0f
        v.bubbleT = 0f
        v.islandMode = islandMode
        v.lyrics = lyrics
        artworkUrl?.let { loadArtwork(it) }
    }

    fun hide() {
        mainHandler.removeCallbacks(autoCollapse)
        animator?.cancel()
        animator = null
        snapAnimator?.cancel()
        snapAnimator = null
        val v = view ?: return
        try {
            windowManager.removeViewImmediate(v)
        } catch (_: Exception) {
        }
        view = null
        params = null
        expanded = false
    }

    fun release() {
        hide()
        ioExecutor.shutdownNow()
    }

    fun update(
        title: String,
        artist: String,
        artworkUrl: String?,
        isPlaying: Boolean,
        isBuffering: Boolean,
        positionMs: Long,
        durationMs: Long,
        speed: Float
    ) {
        val v = view
        val urlChanged = artworkUrl != this.artworkUrl
        this.artworkUrl = artworkUrl
        if (v == null) return

        v.title = title
        v.artist = artist
        v.isPlaying = isPlaying
        v.isBuffering = isBuffering
        v.durationMs = durationMs
        v.speed = speed
        v.setPosition(positionMs)
        if (urlChanged) {
            val url = artworkUrl
            if (url.isNullOrBlank()) v.artwork = null else loadArtwork(url)
        }
        v.ensureLoop()
        v.invalidate()
    }

    private fun loadArtwork(url: String) {
        val cached = artworkCache.get(url)
        if (cached != null) {
            view?.artwork = cached
            return
        }
        view?.artwork = null
        ioExecutor.execute {
            val bmp = downloadScaled(url, 200)
            if (bmp != null) {
                artworkCache.put(url, bmp)
                mainHandler.post {
                    if (artworkUrl == url) view?.artwork = bmp
                }
            }
        }
    }

    private fun downloadScaled(url: String, target: Int): Bitmap? {
        return try {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 8000
                instanceFollowRedirects = true
            }
            val bytes = conn.inputStream.use { it.readBytes() }
            conn.disconnect()
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sample = 1
            while (bounds.outWidth / (sample * 2) >= target && bounds.outHeight / (sample * 2) >= target) {
                sample *= 2
            }
            val opts = BitmapFactory.Options().apply {
                inSampleSize = sample
                inPreferredConfig = Bitmap.Config.RGB_565
            }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        } catch (_: Exception) {
            null
        }
    }

    private fun setMode(newMode: Int) {
        val v = view ?: return
        if (mode == newMode) return
        mode = newMode
        expanded = newMode == MODE_EXPANDED
        mainHandler.removeCallbacks(autoCollapse)
        if (expanded) mainHandler.postDelayed(autoCollapse, 6000L)

        animator?.cancel()
        val from = shape
        val to = newMode.toFloat()
        val growing = to > from
        animator = ValueAnimator.ofFloat(from, to).apply {
            duration = if (growing) 380L else 280L
            interpolator = if (growing) OvershootInterpolator(0.85f) else DecelerateInterpolator(1.6f)
            addUpdateListener {
                applyLayout(it.animatedValue as Float)
            }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(a: android.animation.Animator) {
                    if (view === v && mode == newMode) {
                        applyLayout(to)
                        if (newMode == MODE_BUBBLE) {
                            // Setelah menciut jadi bubble, tempel ke tepi terdekat.
                            params?.let { p ->
                                val maxX = max(0, (screenWidth() - p.width) / 2 - dp(6f))
                                snapX(p, if (p.x >= 0) maxX else -maxX)
                                GemaOverlayPrefs.savePosition(appContext, p.x, p.y)
                            }
                        } else if (newMode == MODE_PILL) {
                            params?.let { p -> if (abs(p.x) < dp(36f)) snapX(p, 0) }
                        }
                    }
                }
            })
            start()
        }
        v.ensureLoop()
    }

    /** s: 0 = bubble, 1 = pil, 2 = kartu. Nilai di luar rentang (overshoot) dibatasi. */
    private fun applyLayout(s: Float = shape) {
        val v = view ?: return
        val p = params ?: return
        shape = s
        val c = s.coerceIn(0f, 2.04f)
        val mw = miniWidth().toFloat()
        val mh = miniHeight().toFloat()
        val bs = bubbleSize().toFloat()
        val w: Float
        val h: Float
        if (c <= 1f) {
            w = bs + (mw - bs) * c
            h = bs + (mh - bs) * c
        } else {
            val e = c - 1f
            w = mw + (expandedWidth() - mw) * e
            h = mh + (expandedHeight() - mh) * e
        }
        v.expandT = (c - 1f).coerceIn(0f, 1f)
        v.bubbleT = (1f - c).coerceIn(0f, 1f)
        p.width = w.toInt()
        p.height = h.toInt()
        clampPosition(p)
        try {
            windowManager.updateViewLayout(v, p)
        } catch (_: Exception) {
        }
    }

    /** Jaga agar island tidak keluar dari layar saat digeser / melebar. */
    private fun clampPosition(p: WindowManager.LayoutParams) {
        val sw = screenWidth()
        val sh = appContext.resources.displayMetrics.heightPixels
        val maxX = max(0, (sw - p.width) / 2)
        p.x = p.x.coerceIn(-maxX, maxX)
        val maxY = max(0, sh - p.height - dp(24f))
        p.y = p.y.coerceIn(0, maxY)
    }
}
