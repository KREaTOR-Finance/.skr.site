// Signs release builds with the existing SKR.site key (same key as v1.0.0, so v2 installs as an update).
// Nothing secret lives in the repo: Gradle reads the keystore path and passwords from env vars at build time.
//   SKR_RELEASE_STORE_FILE, SKR_RELEASE_STORE_PASSWORD, SKR_RELEASE_KEY_ALIAS, SKR_RELEASE_KEY_PASSWORD
const { withAppBuildGradle } = require('expo/config-plugins')

const BLOCK = `
        release {
            def sf = System.getenv("SKR_RELEASE_STORE_FILE")
            if (sf) {
                storeFile file(sf)
                storePassword System.getenv("SKR_RELEASE_STORE_PASSWORD")
                keyAlias System.getenv("SKR_RELEASE_KEY_ALIAS")
                keyPassword System.getenv("SKR_RELEASE_KEY_PASSWORD") ?: System.getenv("SKR_RELEASE_STORE_PASSWORD")
            }
        }`

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents
    if (!g.includes('SKR_RELEASE_STORE_FILE')) {
      g = g.replace(/signingConfigs\s*\{/, (m) => m + BLOCK)
      g = g.replace(/(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/, '$1signingConfig System.getenv("SKR_RELEASE_STORE_FILE") ? signingConfigs.release : signingConfigs.debug')
    }
    cfg.modResults.contents = g
    return cfg
  })
}
