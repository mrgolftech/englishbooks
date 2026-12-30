package xyz.littleread.app

import android.content.Context
import android.speech.tts.TextToSpeech
import android.webkit.JavascriptInterface
import java.util.Locale

class NativeBridge(
    context: Context,
    private val webAssetCache: WebAssetCache,
    private val onThemeChanged: (String?, Boolean) -> Unit,
    private val onReloadRequested: () -> Unit,
    private val onAppReadyCallback: () -> Unit,
    private val onOrientationRequested: (String) -> Unit,
) : TextToSpeech.OnInitListener {

    private val appCtx = context.applicationContext
    private var tts: TextToSpeech? = null
    @Volatile private var ttsReady = false
    @Volatile private var pendingSpeech: Pair<String, Float>? = null

    private fun ensureTts(): TextToSpeech? {
        tts?.let { return it }
        return synchronized(this) {
            tts ?: runCatching { TextToSpeech(appCtx, this) }.getOrNull().also { tts = it }
        }
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            val res = tts?.setLanguage(Locale.US)
            ttsReady = res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED
            val queued = pendingSpeech
            pendingSpeech = null
            if (ttsReady && queued != null) speak(queued.first, queued.second)
        }
    }

    @JavascriptInterface fun setTheme(isDark: Boolean) = onThemeChanged(null, isDark)
    @JavascriptInterface fun setThemeMode(mode: String?, isDark: Boolean) = onThemeChanged(mode, isDark)
    @JavascriptInterface fun onAppReady() = onAppReadyCallback()
    @JavascriptInterface fun reloadApp() = onReloadRequested()

    @JavascriptInterface
    fun speak(text: String, rate: Float) {
        if (text.isBlank()) return
        val engine = ensureTts() ?: return
        if (!ttsReady) {
            pendingSpeech = text to rate
            return
        }
        runCatching {
            engine.setSpeechRate(rate.coerceIn(0.5f, 1.5f))
            engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "lr_${System.nanoTime()}")
        }
    }

    @JavascriptInterface
    fun setOrientation(mode: String?) {
        onOrientationRequested(if (mode?.trim()?.lowercase() == "portrait") "portrait" else "landscape")
    }

    @JavascriptInterface
    fun getCapabilities(): String =
        "{\"supported\":true,\"version\":2,\"landscapeLocked\":true,\"orientationControl\":true,\"webAssetCache\":true,\"loopbackMedia\":false,\"loopbackPort\":0}"

    @JavascriptInterface fun getWebAssetCacheStats(): String = webAssetCache.getStats().toString()
    @JavascriptInterface fun clearWebAssetCache(): Boolean = webAssetCache.clearAll()
    @JavascriptInterface fun isOnline(): Boolean = webAssetCache.isNetworkAvailable()

    fun shutdown() {
        runCatching { tts?.stop(); tts?.shutdown() }
        tts = null
        ttsReady = false
        pendingSpeech = null
    }
}
