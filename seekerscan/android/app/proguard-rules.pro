# Keep the JavaScript bridge methods (called by name from the web layer).
-keepclassmembers class site.skr.seekerscan.NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
