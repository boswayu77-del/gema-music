#!/usr/bin/env bash
# Pakai di Termux setelah APK baru diupload (mis. ke GitHub Releases):
#   bash tools/make_version_json.sh "https://.../app-release.apk" "Catatan update"
# Otomatis ambil versionName+versionCode dari pubspec.yaml -> tulis version.json
set -euo pipefail
URL="${1:?isi URL APK}"
NOTES="${2:-Versi baru tersedia.}"
V=$(grep -E '^version:' pubspec.yaml | awk '{print $2}')
NAME="${V%%+*}"; CODE="${V##*+}"
cat > version.json <<JSON
{
  "versionCode": $CODE,
  "versionName": "$NAME",
  "apkUrl": "$URL",
  "notes": "$NOTES",
  "force": false
}
JSON
echo "version.json dibuat: $NAME ($CODE)"
