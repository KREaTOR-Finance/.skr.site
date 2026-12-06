#!/usr/bin/env bash
# Builds the signed release APK of the SKR.site app (a thin shell around https://www.skr.site).
# Signing values come from the environment (never from the repo):
#   SEEKERSCAN_STORE_FILE, SEEKERSCAN_STORE_PASSWORD, SEEKERSCAN_KEY_ALIAS (default seekerscan)
# Without them Gradle produces app-release-unsigned.apk, which Android will not install.
set -euo pipefail
cd "$(dirname "$0")/../android"
./gradlew --no-daemon -q assembleRelease
ls -la app/build/outputs/apk/release/
