package xyz.littleread.app

import android.content.Context
import android.speech.tts.TextToSpeech
import android.webkit.JavascriptInterface
import java.util.Locale

class NativeBridge(
    context: Context,
    private val webAssetCache: WebAssetCache,
    private val localMediaServer: LocalMediaServer,
    private val onThemeChanged: (String?, Boolean) -> Unit,
    private val onReloadRequested: () -> Unit,
    private val onAppReadyCallback: () -> Unit,
    private val onOrientationRequested: (String) -> Unit,
) : TextToSpeech.OnInitListener {

    private var tts: TextToSpeech? = null
    @Volatile
    private var ttsReady = false

    init {
        try {
            tts = TextToSpeech(context.applicationContext, this)
        } catch (_: Throwable) {
            tts = null
        }
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            val res = tts?.setLanguage(Locale.US)
            ttsReady = res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED
        }
    }

    @JavascriptInterface
    fun setTheme(isDark: Boolean) {
        onThemeChanged(null, isDark)
    }

    @JavascriptInterface
    fun setThemeMode(mode: String?, isDark: Boolean) {
        onThemeChanged(mode, isDark)
    }

    @JavascriptInterface
    fun onAppReady() {
        onAppReadyCallback()
    }

    @JavascriptInterface
    fun speak(text: String, rate: Float) {
        val engine = tts ?: return
        if (!ttsReady || text.isBlank()) return
        try {
            engine.setSpeechRate(rate.coerceIn(0.5f, 1.5f))
            engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "lr_${System.nanoTime()}")
        } catch (_: Throwable) {
        }
    }

    @JavascriptInterface
    fun reloadApp() {
        onReloadRequested()
    }

    @JavascriptInterface
    fun setOrientation(mode: String?) {
        val target = if (mode?.trim()?.lowercase() == "portrait") "portrait" else "landscape"
        onOrientationRequested(target)
    }

    @JavascriptInterface
    fun getCapabilities(): String =
        "{\"supported\":true,\"version\":2,\"landscapeLocked\":true,\"orientationControl\":true,\"webAssetCache\":true,\"loopbackMedia\":true,\"loopbackPort\":${localMediaServer.ensureStarted()}}"

    @JavascriptInterface
    fun getWebAssetCacheStats(): String = webAssetCache.getStats().toString()

    @JavascriptInterface
    fun clearWebAssetCache(): Boolean = webAssetCache.clearAll()

    @JavascriptInterface
    fun isOnline(): Boolean = webAssetCache.isNetworkAvailable()

    fun shutdown() {
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Throwable) {
        }
        tts = null
        ttsReady = false
    }
}
