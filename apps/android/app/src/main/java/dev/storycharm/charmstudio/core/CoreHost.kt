package dev.storycharm.charmstudio.core

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import kotlinx.coroutines.withTimeout
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/** Hosts the studio core (contract 4) in a hidden WebView loaded only from bundled assets. */
class CoreHost(context: Context) {
    private val app = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private var web: WebView? = null
    private val ready = CompletableDeferred<Unit>()
    private val pending = ConcurrentHashMap<Int, CompletableDeferred<Validation>>()
    private val ids = AtomicInteger()

    /** Called on the WebView's bridge thread for every message except `validated`. */
    @Volatile var listener: ((CoreMessage) -> Unit)? = null

    /** Which bundle is loaded: the real core when it was bundled, else the debug stub. */
    val usingStub: Boolean = CoreAssets.entry(app).second

    private inner class Bridge {
        @JavascriptInterface fun post(s: String) = onMessage(CoreMessage.parse(s))
    }

    internal fun onMessage(m: CoreMessage) {
        if (m is CoreMessage.Validated) {
            val d = pending.remove(m.reqId) ?: return
            if (m.result != null) d.complete(m.result) else d.completeExceptionally(IllegalStateException(m.error ?: "validate failed"))
        } else listener?.invoke(m)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun create() {
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(app)).build()
        val w = WebView(app)
        w.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkLoads = true
        }
        w.addJavascriptInterface(Bridge(), "CharmNative")
        w.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(r.url)
                    ?: WebResourceResponse("text/plain", "utf-8", 403, "Blocked", emptyMap(), "".byteInputStream())

            override fun onPageFinished(v: WebView, url: String) {
                v.evaluateJavascript(Js.PICTURES_AT_ONCE, null)
                v.evaluateJavascript("typeof window.charmCore") { Log.d(TAG, "core loaded: charmCore=$it url=$url") }
                if (!ready.isCompleted) ready.complete(Unit)
            }
        }
        web = w
        w.loadUrl(CoreAssets.entry(app).first)
    }

    suspend fun ensureLoaded() {
        if (web == null) main.post { if (web == null) create() }
        withTimeout(20_000) { ready.await() }
        repeat(100) {
            if (eval("typeof window.charmCore") == "\"object\"") return
            delay(100)
        }
        error("The studio core did not start.")
    }

    private suspend fun eval(js: String): String {
        val d = CompletableDeferred<String>()
        main.post { web?.evaluateJavascript(js) { d.complete(it ?: "null") } ?: d.complete("null") }
        return d.await()
    }

    private fun run(js: String) { main.post { web?.evaluateJavascript(js, null) } }

    /** The last answer, so a screen that comes back shows it at once and keeps its place. */
    @Volatile private var last: Pair<String, Validation>? = null
    fun lastCheck(story: String): Validation? = last?.takeIf { it.first == story }?.second

    suspend fun validate(story: String): Validation {
        ensureLoaded()
        val id = ids.incrementAndGet()
        val d = CompletableDeferred<Validation>().also { pending[id] = it }
        run(Js.validate(id, story))
        return try { withTimeout(60_000) { d.await() }.also { last = story to it } } finally { pending.remove(id) }
    }

    suspend fun build(story: String, voice: Boolean) { ensureLoaded(); run(Js.build(story, voice)) }
    fun voiceResult(id: String, sampleRate: Int, pcmB64: String) = run(Js.voiceResult(id, sampleRate, pcmB64))
    fun voiceFailed(id: String, error: String) = run(Js.voiceFailed(id, error))
    fun cancel() = run(Js.CANCEL)

    companion object { private const val TAG = "CharmCore" }
}

object CoreAssets {
    private const val BASE = "https://appassets.androidplatform.net/assets/"
    /** The core's playable preview, without its own editor. */
    const val EXPLORE = BASE + "core/preview.html?embed=1"

    /** (entry url, isStub). The real core is bundled from apps/core/dist; debug builds fall back to the stub. */
    fun entry(c: Context): Pair<String, Boolean> =
        if (has(c, "core", "index.html")) BASE + "core/index.html" to false else BASE + "core-stub/index.html" to true

    fun has(c: Context, dir: String, file: String) = c.assets.list(dir)?.contains(file) == true

    /** The story prompt: apps/core/STORY-PROMPT.md when bundled, else a placeholder. */
    fun storyPrompt(c: Context): Pair<String, Boolean> {
        val real = has(c, "prompt", "STORY-PROMPT.md")
        val path = if (real) "prompt/STORY-PROMPT.md" else "story-prompt-placeholder.md"
        return c.assets.open(path).bufferedReader().use { it.readText() } to real
    }
}
