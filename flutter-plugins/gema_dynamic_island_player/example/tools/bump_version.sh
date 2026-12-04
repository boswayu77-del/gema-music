#!/usr/bin/env bash
# Naikkan build number di pubspec.yaml (1.0.0+1 -> 1.0.0+2). Wajib sebelum build rilis baru.
set -euo pipefail
V=$(grep -E '^version:' pubspec.yaml | awk '{print $2}')
NAME="${V%%+*}"; CODE="${V##*+}"
NEW=$((CODE+1))
sed -i "s/^version: .*/version: $NAME+$NEW/" pubspec.yaml
echo "version: $NAME+$NEW"
