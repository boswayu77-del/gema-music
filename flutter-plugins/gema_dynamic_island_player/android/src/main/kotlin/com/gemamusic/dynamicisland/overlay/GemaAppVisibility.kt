package com.gemamusic.dynamicisland.overlay

import android.app.Activity
import android.app.Application
import android.os.Bundle
import java.util.concurrent.CopyOnWriteArraySet

/**
 * Melacak apakah aplikasi sedang terlihat di layar (ada Activity yang started).
 * Dynamic Island melayang hanya muncul saat aplikasi berada di latar belakang,
 * sehingga tidak dobel dengan Dynamic Island di dalam aplikasi (Flutter).
 */
object GemaAppVisibility {
    @Volatile
    private var startedCount = 0
    private var registered = false
    private val listeners = CopyOnWriteArraySet<() -> Unit>()

    val isForeground: Boolean
        get() = startedCount > 0

    fun addListener(listener: () -> Unit) {
        listeners.add(listener)
    }

    fun removeListener(listener: () -> Unit) {
        listeners.remove(listener)
    }

    @Synchronized
    fun register(application: Application) {
        if (registered) return
        registered = true
        application.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
            override fun onActivityStarted(activity: Activity) {
                startedCount++
                notifyChanged()
            }

            override fun onActivityStopped(activity: Activity) {
                startedCount = (startedCount - 1).coerceAtLeast(0)
                notifyChanged()
            }

            override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
            override fun onActivityResumed(activity: Activity) {}
            override fun onActivityPaused(activity: Activity) {}
            override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
            override fun onActivityDestroyed(activity: Activity) {}
        })
    }

    private fun notifyChanged() {
        listeners.forEach { it() }
    }
}
