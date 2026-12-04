package com.gemamusic.dynamicisland.overlay

import android.content.Context
import android.provider.Settings

/** Pengaturan Dynamic Island melayang (disimpan native agar tetap jalan saat Flutter mati). */
object GemaOverlayPrefs {
    private const val FILE = "gema_island_overlay"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_X = "x"
    private const val KEY_Y = "y"
    private const val KEY_MODE = "island_mode"
    const val UNSET = Int.MIN_VALUE

    /** Mode kartu island (player / lyrics / karaoke), disimpan native agar tetap ada saat Flutter mati. */
    fun mode(context: Context): String =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getString(KEY_MODE, "player") ?: "player"

    fun setMode(context: Context, mode: String) {
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
            .edit().putString(KEY_MODE, mode).apply()
    }

    fun isEnabled(context: Context): Boolean =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getBoolean(KEY_ENABLED, true)

    fun setEnabled(context: Context, enabled: Boolean) {
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
            .edit().putBoolean(KEY_ENABLED, enabled).apply()
    }

    fun canDraw(context: Context): Boolean = Settings.canDrawOverlays(context)

    fun savedX(context: Context): Int =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getInt(KEY_X, 0)

    fun savedY(context: Context): Int =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getInt(KEY_Y, UNSET)

    fun savePosition(context: Context, x: Int, y: Int) {
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
            .edit().putInt(KEY_X, x).putInt(KEY_Y, y).apply()
    }
}
