package dev.storycharm.charmstudio.ui

import android.annotation.SuppressLint
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import dev.storycharm.charmstudio.AppGraph
import dev.storycharm.charmstudio.core.CoreAssets
import dev.storycharm.charmstudio.core.Js

internal fun hasExplore(g: AppGraph) = !g.core.usingStub

/** The story, playable before it is built or sent: the core's own live preview, the same drawing code the build
 *  uses. Bundled files only: every other request is refused, and nothing is kept. */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun StoryExplore(text: String, onBack: () -> Unit) = SubPage("Explore the story", onBack) {
    AndroidView({ ctx ->
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(ctx)).build()
        WebView(ctx).apply {
            settings.apply { javaScriptEnabled = true; allowFileAccess = false; allowContentAccess = false; blockNetworkLoads = true }
            setBackgroundColor(android.graphics.Color.TRANSPARENT)
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? =
                    loader.shouldInterceptRequest(r.url) ?: WebResourceResponse("text/plain", "utf-8", 403, "Blocked", emptyMap(), "".byteInputStream())
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = true
                override fun onPageFinished(v: WebView, url: String) = v.evaluateJavascript(Js.explore(text), null)
            }
            loadUrl(CoreAssets.EXPLORE)
        }
    }, Modifier.fillMaxSize(), onRelease = { it.destroy() })
}
