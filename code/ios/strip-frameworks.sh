#!/bin/sh
# Release builds: take the local symbols out of the prebuilt frameworks (React, Hermes, the Expo
# modules), which ship with them: 14 MB less in every install. The exported symbols stay, and so does
# the code. Run after "[CP] Embed Pods Frameworks", which signs the frameworks; they are signed again.
# The untouched binaries are kept in ios/build (not versioned), by UUID the same as the shipped ones:
# symbolicating a crash report's frames inside them needs the copy of that build (atos -o).
set -eu

[ "$CONFIGURATION" = "Release" ] || exit 0

FRAMEWORKS="$TARGET_BUILD_DIR/$FRAMEWORKS_FOLDER_PATH"
KEEP="$SRCROOT/build/unstripped-frameworks/${MARKETING_VERSION:-0}-${CURRENT_PROJECT_VERSION:-0}"

[ -d "$FRAMEWORKS" ] || exit 0
mkdir -p "$KEEP"

for NAME in React hermesvm ReactNativeDependencies ExpoCamera ExpoFileSystem ExpoFont \
  ExpoMediaLibrary ExpoModulesCore ExpoModulesJSI ExpoModulesWorklets; do
  FRAMEWORK="$FRAMEWORKS/$NAME.framework"
  BINARY="$FRAMEWORK/$NAME"
  [ -f "$BINARY" ] || continue
  cp -f "$BINARY" "$KEEP/$NAME"
  strip -x "$BINARY"
  if [ "${CODE_SIGNING_ALLOWED:-NO}" = "YES" ] && [ -n "${EXPANDED_CODE_SIGN_IDENTITY:-}" ]; then
    /usr/bin/codesign --force --sign "$EXPANDED_CODE_SIGN_IDENTITY" \
      --preserve-metadata=identifier,entitlements --timestamp=none "$FRAMEWORK"
  fi
done
