package xyz.littleread.app

import android.app.Application
import androidx.appcompat.app.AppCompatDelegate

class LittleReadApp : Application() {
    override fun onCreate() {
        super.onCreate()
        AppCompatDelegate.setDefaultNightMode(ThemePrefs.resolveNightMode(this))
    }
}
