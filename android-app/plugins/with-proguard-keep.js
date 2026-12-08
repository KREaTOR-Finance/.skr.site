// Keeps classes that Expo creates by reflection, so the minified release build can construct them
// (expo-gl's GLView crashed with "Didn't find a correct constructor" without this).
const fs = require('fs')
const path = require('path')
const { withDangerousMod } = require('expo/config-plugins')

const RULES = `
# --- SKR.site: keep reflectively-constructed Expo views (expo-gl) ---
-keep class expo.modules.gl.** { *; }
-keep class * extends expo.modules.kotlin.views.ExpoView { <init>(...); }
`

module.exports = function withProguardKeep(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro')
    const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
    if (!cur.includes('SKR.site: keep')) fs.writeFileSync(file, cur + RULES)
    return cfg
  }])
}
