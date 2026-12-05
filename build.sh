#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
release="$(/bin/cat VERSION)"
[[ "$release" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo 'VERSION 须为数字版本号。'; exit 1; }
out=${1:-"$PWD/dist"}
case "$out" in /*) ;; *) out="$PWD/$out";; esac
/bin/mkdir -p "$out"
stage=$(/usr/bin/mktemp -d)
trap '/bin/rm -rf "$stage"' EXIT
layout="$stage/volume"
app="$layout/安装 Craft REA.app"
contents="$app/Contents"
/bin/mkdir -p "$contents/MacOS" "$contents/Resources"

for arch in arm64 x86_64; do
  /usr/bin/xcrun swiftc -O -parse-as-library -target "$arch-apple-macosx14.0" plugin/Installer.swift -o "$stage/$arch"
done
/usr/bin/lipo -create "$stage/arm64" "$stage/x86_64" -output "$contents/MacOS/CraftREAInstaller"
/bin/cp plugin/{install.sh,probe.mjs,check.sh,rea-static.mjs} "$contents/Resources/"
/bin/cp VERSION "$contents/Resources/version.txt"
/bin/cp README.md "$layout/安装说明.md"

plist="$contents/Info.plist"
/usr/bin/plutil -create xml1 "$plist"
/usr/bin/plutil -insert CFBundleIdentifier -string local.craftrea.installer2 "$plist"
/usr/bin/plutil -insert CFBundleExecutable -string CraftREAInstaller "$plist"
/usr/bin/plutil -insert CFBundleName -string '安装 Craft REA' "$plist"
/usr/bin/plutil -insert CFBundlePackageType -string APPL "$plist"
/usr/bin/plutil -insert CFBundleShortVersionString -string "$release" "$plist"
/usr/bin/plutil -insert CFBundleVersion -string "$release" "$plist"
/usr/bin/plutil -insert LSMinimumSystemVersion -string '14.0' "$plist"
/usr/bin/codesign --force --sign - "$app"
/usr/bin/codesign --verify --deep --strict "$app"
/usr/bin/lipo -verify_arch arm64 x86_64 "$contents/MacOS/CraftREAInstaller"

name="Craft-REA-$release-macOS-universal.dmg"
/usr/bin/hdiutil create -ov -format UDZO -volname 'Craft REA 安装包' -srcfolder "$layout" "$out/$name"
/usr/bin/hdiutil verify "$out/$name"
(cd "$out" && /usr/bin/shasum -a 256 "$name" > "$name.sha256")
echo "$out/$name"
