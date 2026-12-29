#!/bin/bash
# Build an ad-hoc signed local preview only. Never copy the project or .env files.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
app="$work/ApplyNEU.app"
ditto node_modules/electron/dist/Electron.app "$app"
contents="$app/Contents"
plist="$contents/Info.plist"
arch=$(lipo -archs "$contents/MacOS/Electron")
[[ "$arch" == arm64 ]] || { echo "Expected Apple Silicon Electron"; exit 1; }
for key in CFBundleName CFBundleDisplayName; do
  plutil -replace "$key" -string ApplyNEU "$plist"
done
plutil -replace CFBundleIdentifier -string com.applyneu.preview "$plist"
plutil -replace CFBundleShortVersionString -string "$(node -p 'require("./package.json").version')" "$plist"
plutil -insert CFBundleURLTypes -json '[{"CFBundleURLName":"ApplyNEU","CFBundleURLSchemes":["applyneu"]}]' "$plist"
plutil -remove ElectronAsarIntegrity "$plist"
rm "$contents/Resources/default_app.asar"
dest="$contents/Resources/app"
mkdir -p "$dest/frontend" "$dest/electron"
cp electron/{main,preload}.js "$dest/electron/"
cp -R frontend/dist "$dest/frontend/"
node -e 'const {name,version,main}=require("./package.json"); console.log(JSON.stringify({name,version,main,productName:"ApplyNEU"}))' > "$dest/package.json"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
output=${PREVIEW_OUTPUT:-website/out}
mkdir -p "$output"
ditto -c -k --keepParent "$app" "$work/ApplyNEU-arm64.zip"
mv "$work/ApplyNEU-arm64.zip" "$output/"
