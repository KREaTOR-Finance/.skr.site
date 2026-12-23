// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config')
const expoConfig = require('eslint-config-expo/flat')

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'android/*', 'lib/seekerscan/*'],
  },
  {
    // React Compiler advisory rules. The compiler is off in this app, and these flag the normal
    // "load on mount" effect pattern and Reanimated shared-value writes inside worklets.
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/refs': 'warn',
    },
  },
])
