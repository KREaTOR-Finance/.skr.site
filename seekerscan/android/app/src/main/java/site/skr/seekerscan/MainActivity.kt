package site.skr.seekerscan

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

/**
 * The SKR.site Android app: a thin, read-only shell around https://www.skr.site (SeekerScan explorer,
 * SKR metrics and the Passport). The app holds no keys and no secrets. All chain reads go through
 * skr.site's own servers, which call Helius server-side.
 *
 * Only skr.site pages open inside the app. Every other link (Solscan, GitHub, and pages that .skr
 * holders publish on name.skr.site) opens in the phone's browser, so the WebView never shows
 * untrusted content. There is no JavaScript bridge.
 */
class MainActivity : Activity() {
    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        webView.setBackgroundColor(0xFF0A0A0A.toInt())
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setGeolocationEnabled(false)
            userAgentString = "$userAgentString SKRsiteApp/${BuildConfig.VERSION_NAME}"
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (isAppUrl(url)) return false
                if (url.scheme == "https" || url.scheme == "http") {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE))
                    } catch (_: Exception) {
                    }
                }
                return true
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) showOffline(request.url.toString())
            }
        }

        if (savedInstanceState != null) webView.restoreState(savedInstanceState)
        else webView.loadUrl(START_URL)
    }

    private fun showOffline(failedUrl: String) {
        val retry = if (isAppUrl(Uri.parse(failedUrl))) failedUrl else START_URL
        val html = """
            <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
            <style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0a;color:#e8e8e8;
            font-family:system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}
            h1{font-size:22px;margin:0 0 8px}p{color:#9a9a9a;line-height:1.5;margin:0 0 20px}
            a{display:inline-block;background:#00c9a7;color:#04110e;font-weight:700;padding:12px 22px;border-radius:12px;text-decoration:none}</style>
            </head><body><div><h1>No connection</h1><p>SKR.site needs the internet to read Solana.<br>Check your connection and try again.</p>
            <a href="${retry.replace("\"", "%22")}">Try again</a></div></body></html>
        """.trimIndent()
        webView.loadDataWithBaseURL(START_URL, html, "text/html", "utf-8", failedUrl)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        const val START_URL = "https://www.skr.site/"
        private val APP_HOSTS = setOf("skr.site", "www.skr.site")
        fun isAppUrl(url: Uri): Boolean = url.scheme == "https" && url.host in APP_HOSTS
    }
}
