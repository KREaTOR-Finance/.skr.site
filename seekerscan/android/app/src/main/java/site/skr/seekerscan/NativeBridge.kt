package site.skr.seekerscan

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Executors

/**
 * The only door to the network. It talks HTTPS to a fixed allowlist of read-only Solana endpoints,
 * and inserts the user's Helius key itself so the key never enters the web layer.
 * There is no signing, no wallet connection and no other capability here.
 */
class NativeBridge(private val context: Context, private val webView: WebView) {
    private val prefs = context.getSharedPreferences("seekerscan", Context.MODE_PRIVATE)
    private val pool = Executors.newFixedThreadPool(4)
    private val main = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun request(id: String, method: String, url: String, body: String) {
        pool.execute {
            val (status, text) = try {
                perform(method, url, body)
            } catch (e: Exception) {
                // Never echo the URL: once the key is inserted it would contain it.
                0 to "{\"error\":\"network unavailable (${e.javaClass.simpleName})\"}"
            }
            main.post {
                if (MainActivity.isAppPage(webView.url)) {
                    webView.evaluateJavascript(
                        "window.__seekerResponse(${JSONObject.quote(id)},$status,${JSONObject.quote(text)})",
                        null,
                    )
                }
            }
        }
    }

    private fun perform(method: String, rawUrl: String, body: String): Pair<Int, String> {
        val parsed = URL(rawUrl)
        if (parsed.protocol != "https" || parsed.host !in ALLOWED_HOSTS) {
            return 0 to "{\"error\":\"host not allowed\"}"
        }
        if (method != "GET" && method != "POST") return 0 to "{\"error\":\"method not allowed\"}"
        var finalUrl = rawUrl
        if (rawUrl.contains(KEY_TOKEN)) {
            if (parsed.host != HELIUS_HOST) return 0 to "{\"error\":\"key only goes to Helius\"}"
            val key = prefs.getString(PREF_KEY, null) ?: return 401 to "{\"error\":\"no Helius key saved\"}"
            finalUrl = rawUrl.replace(KEY_TOKEN, URLEncoder.encode(key, "UTF-8"))
        }
        val conn = URL(finalUrl).openConnection() as HttpURLConnection
        try {
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 15000
            conn.readTimeout = 25000
            conn.requestMethod = method
            conn.setRequestProperty("Accept", "application/json")
            conn.setRequestProperty("User-Agent", "SeekerScan/${BuildConfigLite.VERSION} (Android)")
            if (method == "POST") {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            val status = conn.responseCode
            val stream = if (status >= 400) conn.errorStream else conn.inputStream
            val out = ByteArrayOutputStream()
            stream?.use { input ->
                val buf = ByteArray(16 * 1024)
                while (true) {
                    val n = input.read(buf)
                    if (n < 0) break
                    out.write(buf, 0, n)
                    if (out.size() > MAX_BYTES) return 0 to "{\"error\":\"response too large\"}"
                }
            }
            return status to out.toString("UTF-8")
        } finally {
            conn.disconnect()
        }
    }

    @JavascriptInterface
    fun hasHeliusKey(): Boolean = !prefs.getString(PREF_KEY, null).isNullOrEmpty()

    @JavascriptInterface
    fun setHeliusKey(key: String): Boolean {
        val k = key.trim()
        if (!KEY_SHAPE.matches(k)) return false
        prefs.edit().putString(PREF_KEY, k).apply()
        return true
    }

    @JavascriptInterface
    fun clearHeliusKey() {
        prefs.edit().remove(PREF_KEY).apply()
    }

    @JavascriptInterface
    fun copy(text: String) {
        main.post {
            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("SeekerScan", text.take(200)))
            Toast.makeText(context, "Copied", Toast.LENGTH_SHORT).show()
        }
    }

    fun shutdown() = pool.shutdownNow()

    companion object {
        const val HELIUS_HOST = "mainnet.helius-rpc.com"
        val ALLOWED_HOSTS = setOf(HELIUS_HOST, "api.mainnet-beta.solana.com")
        const val KEY_TOKEN = "__HELIUS_KEY__"
        const val PREF_KEY = "helius_api_key"
        const val MAX_BYTES = 12 * 1024 * 1024
        val KEY_SHAPE = Regex("^[A-Za-z0-9-]{20,80}$")
    }
}

object BuildConfigLite {
    const val VERSION = "0.1.0"
}
