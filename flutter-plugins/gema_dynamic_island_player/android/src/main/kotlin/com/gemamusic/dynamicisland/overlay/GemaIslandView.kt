package com.gemamusic.dynamicisland.overlay

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.os.SystemClock
import android.text.TextPaint
import android.text.TextUtils
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import com.gemamusic.dynamicisland.model.GemaIslandModeKind
import com.gemamusic.dynamicisland.model.GemaLyricsData
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Satu View ringan yang menggambar seluruh Dynamic Island memakai Canvas
 * (tanpa layout/XML/resource) supaya hemat memori & baterai.
 *
 * - expandT 0..1 : morph dari pil mini ke kartu kontrol.
 * - Progress & gelombang dianimasikan dari loop ringan (~25 fps) hanya saat tampil & memutar.
 */
@SuppressLint("ViewConstructor")
internal class GemaIslandView(
    context: Context,
    private val listener: Listener
) : View(context) {

    interface Listener {
        fun onTapBody()
        fun onLongPressBody()
        fun onRequestMinimize()
        fun onRequestCollapse()
        fun onTogglePlayPause()
        fun onNext()
        fun onPrevious()
        fun onSeek(positionMs: Long)
        fun onOpenApp()
        fun onDrag(dx: Float, dy: Float)
        fun onDragEnd()
        fun onInteraction()
        fun onSelectMode(mode: GemaIslandModeKind)
        fun onCycleMode(reverse: Boolean)
    }

    private val density = resources.displayMetrics.density
    private fun dp(v: Float) = v * density
    private fun sp(v: Float) = v * resources.displayMetrics.scaledDensity

    // ---- Data ----
    var title: String = ""
    var artist: String = ""
    var artwork: Bitmap? = null
        set(value) {
            field = value
            invalidate()
        }
    /** Lirik lagu aktif (null / kosong = island tampil seperti biasa, hanya mode Pemutar). */
    var lyrics: GemaLyricsData? = null
        set(value) {
            if (field !== value) {
                field = value
                lastLyricIdx = -2
                invalidate()
            }
        }
    var islandMode: GemaIslandModeKind = GemaIslandModeKind.PLAYER
        set(value) {
            field = value
            invalidate()
        }
    val hasModes: Boolean get() = lyrics?.isEmpty == false
    private val showLyricsUi: Boolean get() = hasModes && islandMode != GemaIslandModeKind.PLAYER

    var isPlaying = false
    var isBuffering = false
    var speed = 1f
    var durationMs = 0L
    private var basePositionMs = 0L
    private var baseTimeMs = 0L

    var expandT = 0f
        set(value) {
            field = value
            invalidate()
        }

    /** 0 = pil, 1 = bubble bulat. */
    var bubbleT = 0f
        set(value) {
            field = value
            invalidate()
        }

    fun setPosition(positionMs: Long) {
        basePositionMs = positionMs
        baseTimeMs = SystemClock.elapsedRealtime()
    }

    private fun currentPositionMs(): Long {
        if (seeking) return (seekFraction * durationMs).toLong()
        val extra = if (isPlaying && !isBuffering) {
            ((SystemClock.elapsedRealtime() - baseTimeMs) * speed).toLong()
        } else 0L
        val p = basePositionMs + extra
        return if (durationMs > 0) p.coerceIn(0L, durationMs) else max(0L, p)
    }

    // ---- Paints ----
    private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK }
    private val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = dp(0.8f)
        color = Color.argb(46, 255, 255, 255)
    }
    private val artPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val artFallbackPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val titlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.BOLD)
    }
    private val artistPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(170, 255, 255, 255)
        typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.NORMAL)
    }
    private val timePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(140, 255, 255, 255)
        typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL)
    }
    private val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        strokeCap = Paint.Cap.ROUND
    }
    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(60, 255, 255, 255) }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    private val iconPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        style = Paint.Style.FILL
    }
    private val iconStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val playBgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    private val darkIconPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#0A0A0F")
        style = Paint.Style.FILL
    }
    private val spinnerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#0A0A0F")
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }

    private val lyricPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.BOLD)
    }
    private val pillPaint = Paint(Paint.ANTI_ALIAS_FLAG)

    private val tmpRect = RectF()
    private val tmpPath = Path()
    private val clipPath = Path()
    private val srcRect = Rect()

    // Aksen (merah Apple Music -> pink) untuk gelombang
    private val accentA = Color.parseColor("#FA243C")
    private val accentB = Color.parseColor("#FF8BA7")

    // ---- Interaksi ----
    private enum class Hit { NONE, SEEK, PLAY, NEXT, PREV, OPEN, COLLAPSE, MINIMIZE, LYRICS, MODE, BODY }

    private var downHit = Hit.NONE
    private var downX = 0f
    private var downY = 0f
    private var lastRawX = 0f
    private var lastRawY = 0f
    private var dragging = false
    private var longPressed = false
    private var seeking = false
    private var seekFraction = 0f
    private var swipeConsumed = false
    private var downModeIdx = 0
    private val touchSlop = ViewConfiguration.get(context).scaledTouchSlop.toFloat()

    // ---- Loop animasi ringan ----
    private val tick = object : Runnable {
        override fun run() {
            if (!isAttachedToWindow) return
            invalidate()
            if (isPlaying || isBuffering || expandT > 0f || bubbleT > 0f) {
                postDelayed(this, 40L)
            } else {
                loopRunning = false
            }
        }
    }
    private var loopRunning = false

    fun ensureLoop() {
        if (!loopRunning && isAttachedToWindow) {
            loopRunning = true
            postDelayed(tick, 40L)
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        ensureLoop()
    }

    override fun onDetachedFromWindow() {
        removeCallbacks(tick)
        removeCallbacks(longPressRunnable)
        loopRunning = false
        super.onDetachedFromWindow()
    }

    // ---- Geometri expanded (dalam px) ----
    private fun controlsCy() = dp(140f)
    private fun playCenter() = Pair(width / 2f, controlsCy())
    private fun prevCenter() = Pair(width / 2f - dp(74f), controlsCy())
    private fun nextCenter() = Pair(width / 2f + dp(74f), controlsCy())
    private fun openCenter() = Pair(dp(34f), controlsCy())
    private fun collapseCenter() = Pair(width - dp(34f), controlsCy())
    private fun minimizeCenter() = Pair(width - dp(30f), dp(34f))

    private val longPressRunnable = Runnable {
        if (downHit == Hit.BODY && !dragging && expandT < 0.5f) {
            longPressed = true
            performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS)
            listener.onLongPressBody()
        }
    }
    private fun pillCy() = dp(184f)
    private fun pillSegW() = dp(40f)
    private fun lyricsZoneTop() = dp(64f)
    private fun lyricsZoneBottom() = dp(118f)
    private fun seekTop() = dp(76f)
    private fun seekBottom() = dp(104f)
    private fun seekLeft() = dp(16f)
    private fun seekRight() = width - dp(16f)

    private fun near(c: Pair<Float, Float>, x: Float, y: Float, r: Float): Boolean {
        val dx = x - c.first
        val dy = y - c.second
        return dx * dx + dy * dy <= r * r
    }

    private fun hitTest(x: Float, y: Float): Hit {
        if (expandT < 0.85f) return Hit.BODY
        if (near(playCenter(), x, y, dp(32f))) return Hit.PLAY
        if (near(nextCenter(), x, y, dp(30f))) return Hit.NEXT
        if (near(prevCenter(), x, y, dp(30f))) return Hit.PREV
        if (near(openCenter(), x, y, dp(26f))) return Hit.OPEN
        if (near(collapseCenter(), x, y, dp(26f))) return Hit.COLLAPSE
        if (near(minimizeCenter(), x, y, dp(22f))) return Hit.MINIMIZE
        if (hasModes) {
            if (abs(y - pillCy()) <= dp(15f)) {
                val rel = (x - (width / 2f - pillSegW() * 1.5f)) / pillSegW()
                if (rel >= 0f && rel < 3f) {
                    downModeIdx = rel.toInt().coerceIn(0, 2)
                    return Hit.MODE
                }
            }
            if (showLyricsUi && y in lyricsZoneTop()..lyricsZoneBottom()) return Hit.LYRICS
        }
        if (y in seekTop()..seekBottom() && x in (seekLeft() - dp(8f))..(seekRight() + dp(8f)) && durationMs > 0) {
            return Hit.SEEK
        }
        return Hit.BODY
    }

    private fun fractionForX(x: Float): Float {
        val l = seekLeft()
        val r = seekRight()
        return ((x - l) / (r - l)).coerceIn(0f, 1f)
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                listener.onInteraction()
                downX = event.x
                downY = event.y
                lastRawX = event.rawX
                lastRawY = event.rawY
                dragging = false
                longPressed = false
                swipeConsumed = false
                downHit = hitTest(event.x, event.y)
                if (downHit == Hit.BODY) {
                    postDelayed(longPressRunnable, ViewConfiguration.getLongPressTimeout().toLong())
                }
                if (downHit == Hit.SEEK) {
                    seeking = true
                    seekFraction = fractionForX(event.x)
                    parent?.requestDisallowInterceptTouchEvent(true)
                    invalidate()
                }
                return true
            }

            MotionEvent.ACTION_MOVE -> {
                listener.onInteraction()
                if (downHit == Hit.SEEK) {
                    seekFraction = fractionForX(event.x)
                    invalidate()
                    return true
                }
                if (downHit == Hit.LYRICS) {
                    // Geser kiri/kanan pada area lirik = ganti mode (sama dengan island di dalam app).
                    val dx = event.x - downX
                    if (!swipeConsumed && abs(dx) > dp(44f)) {
                        swipeConsumed = true
                        performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK)
                        listener.onCycleMode(reverse = dx > 0f)
                    }
                    return true
                }
                if (downHit == Hit.MODE) return true
                val movedFar = abs(event.x - downX) > touchSlop || abs(event.y - downY) > touchSlop
                if (!dragging && movedFar) {
                    dragging = true
                    removeCallbacks(longPressRunnable)
                }
                if (dragging && !longPressed) {
                    listener.onDrag(event.rawX - lastRawX, event.rawY - lastRawY)
                    lastRawX = event.rawX
                    lastRawY = event.rawY
                }
                return true
            }

            MotionEvent.ACTION_UP -> {
                removeCallbacks(longPressRunnable)
                if (longPressed) {
                    longPressed = false
                    downHit = Hit.NONE
                    return true
                }
                if (dragging) {
                    dragging = false
                    listener.onDragEnd()
                } else {
                    when (downHit) {
                        Hit.SEEK -> {
                            val target = (fractionForX(event.x) * durationMs).toLong()
                            setPosition(target)
                            listener.onSeek(target)
                        }
                        Hit.PLAY -> listener.onTogglePlayPause()
                        Hit.NEXT -> listener.onNext()
                        Hit.PREV -> listener.onPrevious()
                        Hit.OPEN -> listener.onOpenApp()
                        Hit.COLLAPSE -> listener.onRequestCollapse()
                        Hit.MINIMIZE -> listener.onRequestMinimize()
                        Hit.MODE -> listener.onSelectMode(GemaIslandModeKind.values()[downModeIdx])
                        Hit.LYRICS -> if (!swipeConsumed) listener.onOpenApp()
                        Hit.BODY -> if (expandT < 0.5f) listener.onTapBody()
                        Hit.NONE -> Unit
                    }
                }
                seeking = false
                downHit = Hit.NONE
                invalidate()
                return true
            }

            MotionEvent.ACTION_CANCEL -> {
                removeCallbacks(longPressRunnable)
                longPressed = false
                if (dragging) listener.onDragEnd()
                dragging = false
                seeking = false
                downHit = Hit.NONE
                invalidate()
                return true
            }
        }
        return super.onTouchEvent(event)
    }

    // ---- Gambar ----
    private fun lerp(a: Float, b: Float, t: Float) = a + (b - a) * t

    override fun onDraw(canvas: Canvas) {
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return
        val t = expandT.coerceIn(0f, 1f)

        // Latar pil hitam solid ala Dynamic Island
        val radius = min(h / 2f, lerp(dp(19f), dp(34f), t))
        tmpRect.set(0f, 0f, w, h)
        canvas.drawRoundRect(tmpRect, radius, radius, bgPaint)
        tmpRect.set(dp(0.4f), dp(0.4f), w - dp(0.4f), h - dp(0.4f))
        canvas.drawRoundRect(tmpRect, radius, radius, rimPaint)

        // Artwork (morph ukuran & posisi)
        val b = bubbleT.coerceIn(0f, 1f)
        val artSize = lerp(lerp(dp(28f), dp(30f), b), dp(56f), t)
        val artLeft = lerp(dp(5f), dp(16f), t)
        val artTop = lerp((h - artSize) / 2f, dp(16f), t)
        drawArtwork(canvas, artLeft, artTop, artSize, lerp(lerp(dp(9f), artSize / 2f, b), dp(12f), t))
        if (b > 0.01f && t < 0.01f) drawRing(canvas, w / 2f, h / 2f, b)

        val miniAlpha = ((1f - t * 3f) * (1f - b * 2.5f)).coerceIn(0f, 1f)
        val expAlpha = ((t - 0.4f) / 0.6f).coerceIn(0f, 1f)
        val now = SystemClock.elapsedRealtime()

        if (miniAlpha > 0.01f) {
            drawMini(canvas, w, h, artLeft + artSize, miniAlpha, now)
        }
        if (expAlpha > 0.01f) {
            drawExpanded(canvas, w, artLeft + artSize, expAlpha, now)
        }
    }

    private fun drawArtwork(canvas: Canvas, left: Float, top: Float, size: Float, r: Float) {
        tmpRect.set(left, top, left + size, top + size)
        val bmp = artwork
        if (bmp != null && !bmp.isRecycled) {
            clipPath.reset()
            clipPath.addRoundRect(tmpRect, r, r, Path.Direction.CW)
            canvas.save()
            canvas.clipPath(clipPath)
            val side = min(bmp.width, bmp.height)
            val sx = (bmp.width - side) / 2
            val sy = (bmp.height - side) / 2
            srcRect.set(sx, sy, sx + side, sy + side)
            canvas.drawBitmap(bmp, srcRect, tmpRect, artPaint)
            canvas.restore()
        } else {
            artFallbackPaint.shader = LinearGradient(
                left, top, left + size, top + size,
                accentA, Color.parseColor("#311022"), Shader.TileMode.CLAMP
            )
            canvas.drawRoundRect(tmpRect, r, r, artFallbackPaint)
        }
    }

    /** Cincin progres tipis mengelilingi cover saat jadi bubble. */
    private fun drawRing(canvas: Canvas, cx: Float, cy: Float, alpha: Float) {
        val r = dp(18f)
        ringPaint.strokeWidth = dp(2f)
        ringPaint.color = Color.argb((40 * alpha).toInt(), 255, 255, 255)
        canvas.drawCircle(cx, cy, r, ringPaint)
        val frac = if (durationMs > 0) (currentPositionMs().toFloat() / durationMs).coerceIn(0f, 1f) else 0f
        ringPaint.color = Color.argb((255 * alpha).toInt(), Color.red(accentA), Color.green(accentA), Color.blue(accentA))
        tmpRect.set(cx - r, cy - r, cx + r, cy + r)
        canvas.drawArc(tmpRect, -90f, 360f * frac, false, ringPaint)
    }

    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }

    private fun drawMini(canvas: Canvas, w: Float, h: Float, artRight: Float, alpha: Float, now: Long) {
        val barsW = dp(20f)
        val barsRight = w - dp(13f)
        drawBars(canvas, barsRight - barsW, h / 2f, barsW, dp(16f), 4, alpha, now)

        val textLeft = artRight + dp(8f)
        val textRight = barsRight - barsW - dp(8f)
        val avail = textRight - textLeft
        if (avail > dp(24f)) {
            titlePaint.textSize = sp(12f)
            titlePaint.alpha = (255 * alpha).toInt()
            val shown = if (showLyricsUi) (currentLyricText() ?: title) else title
            val text = TextUtils.ellipsize(shown, titlePaint, avail, TextUtils.TruncateAt.END).toString()
            val fm = titlePaint.fontMetrics
            val baseline = h / 2f - (fm.ascent + fm.descent) / 2f
            canvas.drawText(text, textLeft, baseline, titlePaint)
        }
    }

    private fun drawExpanded(canvas: Canvas, w: Float, artRight: Float, alpha: Float, now: Long) {
        val a = (255 * alpha).toInt()

        // Judul & artis
        val textLeft = artRight + dp(12f)
        val textRight = w - dp(16f) - dp(34f)
        val avail = max(dp(30f), textRight - textLeft)

        titlePaint.textSize = sp(16f)
        titlePaint.alpha = a
        artistPaint.textSize = sp(13f)
        artistPaint.alpha = (170 * alpha).toInt()
        canvas.drawText(
            TextUtils.ellipsize(title, titlePaint, avail, TextUtils.TruncateAt.END).toString(),
            textLeft, dp(36f), titlePaint
        )
        canvas.drawText(
            TextUtils.ellipsize(artist, artistPaint, avail, TextUtils.TruncateAt.END).toString(),
            textLeft, dp(56f), artistPaint
        )
        // Tombol kecilkan (jadi bubble)
        val mc = minimizeCenter()
        iconStroke.alpha = (210 * alpha).toInt()
        iconStroke.strokeWidth = dp(2f)
        canvas.drawLine(mc.first - dp(7f), mc.second, mc.first + dp(7f), mc.second, iconStroke)

        if (showLyricsUi) {
            drawLyricsZone(canvas, w, alpha, now)
        } else {
        // Progress
        val left = seekLeft()
        val right = seekRight()
        val cy = dp(90f)
        val trackH = if (seeking) dp(7f) else dp(4.5f)
        val frac = if (durationMs > 0) (currentPositionMs().toFloat() / durationMs).coerceIn(0f, 1f) else 0f
        trackPaint.alpha = (60 * alpha).toInt()
        tmpRect.set(left, cy - trackH / 2f, right, cy + trackH / 2f)
        canvas.drawRoundRect(tmpRect, trackH / 2f, trackH / 2f, trackPaint)
        fillPaint.alpha = a
        tmpRect.set(left, cy - trackH / 2f, left + (right - left) * frac, cy + trackH / 2f)
        canvas.drawRoundRect(tmpRect, trackH / 2f, trackH / 2f, fillPaint)

        // Waktu
        timePaint.textSize = sp(11f)
        timePaint.alpha = (140 * alpha).toInt()
        val pos = currentPositionMs()
        val remaining = max(0L, durationMs - pos)
        canvas.drawText(formatTime(pos), left, dp(112f), timePaint)
        val rem = "-" + formatTime(remaining)
        canvas.drawText(rem, right - timePaint.measureText(rem), dp(112f), timePaint)
        }

        // Kontrol
        iconPaint.alpha = a
        iconStroke.alpha = a
        iconStroke.strokeWidth = dp(2f)

        val prev = prevCenter()
        val next = nextCenter()
        drawSkip(canvas, prev.first, prev.second, dp(13f), forward = false)
        drawSkip(canvas, next.first, next.second, dp(13f), forward = true)

        val play = playCenter()
        playBgPaint.alpha = a
        canvas.drawCircle(play.first, play.second, dp(24f), playBgPaint)
        darkIconPaint.alpha = a
        if (isBuffering) {
            spinnerPaint.alpha = a
            spinnerPaint.strokeWidth = dp(2.6f)
            val r = dp(11f)
            tmpRect.set(play.first - r, play.second - r, play.first + r, play.second + r)
            canvas.drawArc(tmpRect, (now / 3L % 360L).toFloat(), 260f, false, spinnerPaint)
        } else if (isPlaying) {
            val bw = dp(4.6f)
            val bh = dp(20f)
            val gap = dp(3.6f)
            tmpRect.set(play.first - gap - bw, play.second - bh / 2f, play.first - gap, play.second + bh / 2f)
            canvas.drawRoundRect(tmpRect, dp(1.6f), dp(1.6f), darkIconPaint)
            tmpRect.set(play.first + gap, play.second - bh / 2f, play.first + gap + bw, play.second + bh / 2f)
            canvas.drawRoundRect(tmpRect, dp(1.6f), dp(1.6f), darkIconPaint)
        } else {
            val s = dp(11f)
            tmpPath.reset()
            tmpPath.moveTo(play.first - s * 0.6f, play.second - s * 1.05f)
            tmpPath.lineTo(play.first - s * 0.6f, play.second + s * 1.05f)
            tmpPath.lineTo(play.first + s * 1.05f, play.second)
            tmpPath.close()
            canvas.drawPath(tmpPath, darkIconPaint)
        }

        // Buka aplikasi (panah diagonal) & ciutkan (chevron atas)
        iconStroke.alpha = (200 * alpha).toInt()
        iconStroke.strokeWidth = dp(1.9f)
        val o = openCenter()
        val os = dp(7f)
        canvas.drawLine(o.first - os, o.second + os, o.first + os, o.second - os, iconStroke)
        tmpPath.reset()
        tmpPath.moveTo(o.first - os * 0.1f, o.second - os)
        tmpPath.lineTo(o.first + os, o.second - os)
        tmpPath.lineTo(o.first + os, o.second + os * 0.1f)
        canvas.drawPath(tmpPath, iconStroke)

        val c = collapseCenter()
        val cs = dp(7f)
        tmpPath.reset()
        tmpPath.moveTo(c.first - cs, c.second + cs * 0.4f)
        tmpPath.lineTo(c.first, c.second - cs * 0.5f)
        tmpPath.lineTo(c.first + cs, c.second + cs * 0.4f)
        canvas.drawPath(tmpPath, iconStroke)

        if (hasModes) drawModePill(canvas, w, alpha)
    }

    // ---- Lirik ----
    private var lastLyricIdx = -2
    private var scrollFrom = 0f
    private var scrollStartMs = 0L

    private fun lyricScrollPos(now: Long, idx: Int): Float {
        val t = ((now - scrollStartMs) / 260f).coerceIn(0f, 1f)
        val eased = 1f - (1f - t) * (1f - t) * (1f - t)
        return scrollFrom + (idx - scrollFrom) * eased
    }

    private fun trackLyricIdx(ly: GemaLyricsData, now: Long): Int {
        val idx = ly.indexAt(ly.effectiveSec(currentPositionMs()))
        if (lastLyricIdx == -2) {
            scrollFrom = idx.toFloat()
            scrollStartMs = now - 1000L
        } else if (idx != lastLyricIdx) {
            scrollFrom = lyricScrollPos(now, lastLyricIdx)
            scrollStartMs = now
        }
        lastLyricIdx = idx
        return idx
    }

    /** Teks baris lirik aktif (null bila belum mulai / jeda instrumental). */
    private fun currentLyricText(): String? {
        val ly = lyrics ?: return null
        if (ly.isEmpty) return null
        val idx = ly.indexAt(ly.effectiveSec(currentPositionMs()))
        if (idx < 0) return null
        val line = ly.lines[idx]
        return if (line.isBlank) null else line.text.trim()
    }

    private fun lineText(ly: GemaLyricsData, i: Int): String {
        val l = ly.lines[i]
        return if (l.isBlank) "♪" else l.text.trim()
    }

    private fun drawLyricsZone(canvas: Canvas, w: Float, alpha: Float, now: Long) {
        val ly = lyrics ?: return
        val idx = trackLyricIdx(ly, now)
        val maxW = w - dp(32f)
        if (islandMode == GemaIslandModeKind.KARAOKE) {
            drawKaraoke(canvas, w, maxW, alpha, ly, idx)
            return
        }
        val scrollPos = lyricScrollPos(now, idx)
        val base = dp(97f)
        val pitch = dp(18f)
        val first = kotlin.math.floor(scrollPos).toInt() - 1
        for (i in first..first + 3) {
            if (i < 0 || i >= ly.lines.size) continue
            val d = i - scrollPos
            val dist = abs(d)
            if (dist > 1.55f) continue
            val weight = (1f - dist).coerceIn(0f, 1f)
            lyricPaint.textSize = sp(lerp(11.5f, 14.5f, weight))
            lyricPaint.isFakeBoldText = weight > 0.5f
            lyricPaint.alpha = (lerp(80f, 255f, weight) * alpha * (1.6f - dist).coerceIn(0f, 1f)).toInt()
            val text = TextUtils.ellipsize(lineText(ly, i), lyricPaint, maxW, TextUtils.TruncateAt.END).toString()
            val x = (w - lyricPaint.measureText(text)) / 2f
            canvas.drawText(text, x, base + d * pitch, lyricPaint)
        }
        lyricPaint.isFakeBoldText = false
    }

    private fun drawKaraoke(canvas: Canvas, w: Float, maxW: Float, alpha: Float, ly: GemaLyricsData, idx: Int) {
        val eff = ly.effectiveSec(currentPositionMs())
        val text = if (idx >= 0) lineText(ly, idx) else "♪"
        // Perkecil font sampai muat 1 baris (minimal 12sp), sisanya dipotong dengan "…".
        var size = 18f
        lyricPaint.isFakeBoldText = true
        lyricPaint.textSize = sp(size)
        while (size > 12f && lyricPaint.measureText(text) > maxW) {
            size -= 1f
            lyricPaint.textSize = sp(size)
        }
        val shown = TextUtils.ellipsize(text, lyricPaint, maxW, TextUtils.TruncateAt.END).toString()
        val tw = lyricPaint.measureText(shown)
        val x = (w - tw) / 2f
        val y = dp(94f)
        lyricPaint.alpha = (80 * alpha).toInt()
        canvas.drawText(shown, x, y, lyricPaint)
        val fill = if (idx >= 0) ly.fillFor(idx, eff) else 0f
        if (fill > 0f) {
            canvas.save()
            canvas.clipRect(x, 0f, x + tw * fill, height.toFloat())
            lyricPaint.alpha = (255 * alpha).toInt()
            canvas.drawText(shown, x, y, lyricPaint)
            canvas.restore()
        }
        // Pratinjau baris berikutnya
        val nextI = idx + 1
        if (nextI in ly.lines.indices) {
            lyricPaint.isFakeBoldText = false
            lyricPaint.textSize = sp(11.5f)
            lyricPaint.alpha = (120 * alpha).toInt()
            val nt = TextUtils.ellipsize(lineText(ly, nextI), lyricPaint, maxW, TextUtils.TruncateAt.END).toString()
            canvas.drawText(nt, (w - lyricPaint.measureText(nt)) / 2f, dp(113f), lyricPaint)
        }
        lyricPaint.isFakeBoldText = false
    }

    /** Pil 3 segmen (Pemutar / Lirik / Karaoke) di bawah kontrol. */
    private fun drawModePill(canvas: Canvas, w: Float, alpha: Float) {
        val cy = pillCy()
        val segW = pillSegW()
        val left = w / 2f - segW * 1.5f
        val half = dp(13f)
        pillPaint.style = Paint.Style.FILL
        pillPaint.color = Color.argb((38 * alpha).toInt(), 255, 255, 255)
        tmpRect.set(left, cy - half, left + segW * 3f, cy + half)
        canvas.drawRoundRect(tmpRect, half, half, pillPaint)
        val sel = islandMode.ordinal
        pillPaint.color = Color.argb((255 * alpha).toInt(), 255, 255, 255)
        tmpRect.set(left + sel * segW + dp(2f), cy - half + dp(2f), left + (sel + 1) * segW - dp(2f), cy + half - dp(2f))
        canvas.drawRoundRect(tmpRect, half, half, pillPaint)
        for (i in 0..2) {
            val cx = left + (i + 0.5f) * segW
            val on = i == sel
            val c = if (on) Color.parseColor("#0A0A0F") else Color.WHITE
            val a = ((if (on) 255 else 190) * alpha).toInt()
            when (i) {
                0 -> { // pemutar: segitiga play
                    pillPaint.color = c
                    pillPaint.alpha = a
                    tmpPath.reset()
                    tmpPath.moveTo(cx - dp(3.5f), cy - dp(5f))
                    tmpPath.lineTo(cx - dp(3.5f), cy + dp(5f))
                    tmpPath.lineTo(cx + dp(5f), cy)
                    tmpPath.close()
                    canvas.drawPath(tmpPath, pillPaint)
                }
                1 -> { // lirik: 3 garis
                    pillPaint.color = c
                    pillPaint.alpha = a
                    val ws = floatArrayOf(10f, 7f, 10f)
                    for (k in 0..2) {
                        val yy = cy + (k - 1) * dp(4f)
                        tmpRect.set(cx - dp(ws[k] / 2f + 1f), yy - dp(0.9f), cx + dp(ws[k] / 2f + 1f), yy + dp(0.9f))
                        canvas.drawRoundRect(tmpRect, dp(1f), dp(1f), pillPaint)
                    }
                }
                else -> { // karaoke: "Aa"
                    lyricPaint.isFakeBoldText = true
                    lyricPaint.textSize = sp(11f)
                    lyricPaint.color = c
                    lyricPaint.alpha = a
                    val t = "Aa"
                    canvas.drawText(t, cx - lyricPaint.measureText(t) / 2f, cy + dp(4f), lyricPaint)
                    lyricPaint.color = Color.WHITE
                    lyricPaint.isFakeBoldText = false
                }
            }
        }
    }

    private fun drawSkip(canvas: Canvas, cx: Float, cy: Float, s: Float, forward: Boolean) {
        val dir = if (forward) 1f else -1f
        tmpPath.reset()
        tmpPath.moveTo(cx - dir * s * 0.95f, cy - s)
        tmpPath.lineTo(cx - dir * s * 0.95f, cy + s)
        tmpPath.lineTo(cx + dir * s * 0.55f, cy)
        tmpPath.close()
        canvas.drawPath(tmpPath, iconPaint)
        val bx = cx + dir * s * 0.85f
        tmpRect.set(min(bx - dp(1.6f), bx + dp(1.6f)), cy - s, max(bx - dp(1.6f), bx + dp(1.6f)), cy + s)
        canvas.drawRoundRect(tmpRect, dp(1.4f), dp(1.4f), iconPaint)
    }

    private fun drawBars(
        canvas: Canvas,
        left: Float,
        cy: Float,
        totalW: Float,
        maxH: Float,
        count: Int,
        alpha: Float,
        now: Long
    ) {
        val barW = totalW / (count * 1.7f)
        val gap = (totalW - barW * count) / (count - 1)
        val tSec = now / 1000.0
        for (i in 0 until count) {
            val factor = if (isPlaying && !isBuffering) {
                val wave = (sin(tSec * (2.8 + i * 0.9) + i * 1.7) + 1.0) * 0.5
                val wave2 = (sin(tSec * 1.7 + i * 2.3) + 1.0) * 0.5
                (0.25 + 0.75 * (wave * 0.65 + wave2 * 0.35)).toFloat()
            } else 0.22f
            val bh = maxH * factor
            val x = left + i * (barW + gap)
            barPaint.color = if (isPlaying) {
                blend(accentA, accentB, i / max(1f, (count - 1).toFloat()))
            } else Color.argb(110, 255, 255, 255)
            barPaint.alpha = (barPaint.alpha * alpha).toInt()
            tmpRect.set(x, cy - bh / 2f, x + barW, cy + bh / 2f)
            canvas.drawRoundRect(tmpRect, barW / 2f, barW / 2f, barPaint)
        }
    }

    private fun blend(a: Int, b: Int, t: Float): Int {
        val r = (Color.red(a) + (Color.red(b) - Color.red(a)) * t).toInt()
        val g = (Color.green(a) + (Color.green(b) - Color.green(a)) * t).toInt()
        val bl = (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * t).toInt()
        return Color.rgb(r, g, bl)
    }

    private fun formatTime(ms: Long): String {
        val total = max(0L, ms / 1000L)
        return "${total / 60}:${(total % 60).toString().padStart(2, '0')}"
    }
}
