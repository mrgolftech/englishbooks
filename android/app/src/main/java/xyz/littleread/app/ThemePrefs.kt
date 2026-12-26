package xyz.littleread.app

import android.app.UiModeManager
import android.content.Context
import android.os.Build
import androidx.appcompat.app.AppCompatDelegate

object ThemePrefs {
    private const val PREFS_NAME = "littleread_prefs"
    private const val KEY_MODE = "theme_mode"
    private const val KEY_IS_DARK = "theme_is_dark"

    fun save(context: Context, mode: String?, isDark: Boolean) {
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_MODE, "light")
            .putBoolean(KEY_IS_DARK, false)
            .apply()
        applyOsNightMode(context, "light")
    }

    fun getMode(context: Context): String = "light"

    fun resolveIsDark(context: Context): Boolean = false

    fun resolveNightMode(context: Context): Int = AppCompatDelegate.MODE_NIGHT_NO

    fun applyOsNightMode(context: Context, mode: String = "light") {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            runCatching {
                val uiModeManager = context.applicationContext.getSystemService(UiModeManager::class.java)
                uiModeManager?.setApplicationNightMode(UiModeManager.MODE_NIGHT_NO)
            }
        }
    }
}
