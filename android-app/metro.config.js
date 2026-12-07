const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
config.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

// One copy of three.js: three/examples import build/three.module.js directly, so point 'three' there too.
const threeModule = path.join(__dirname, 'node_modules', 'three', 'build', 'three.module.js')
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three') return { type: 'sourceFile', filePath: threeModule }
  return context.resolveRequest(context, moduleName, platform)
}

module.exports = config
