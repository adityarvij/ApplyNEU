#!/bin/bash
# npm run release:mac -- --check builds an isolated production preview only.
# npm run release:mac signs, notarizes and publishes from a clean origin/main.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  --check) check=true ;;
  "") check=false ;;
  *) echo "Expected --check or no arguments" >&2; exit 2 ;;
esac
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
if ! "$check"; then
  identity=$(security find-identity -v -p codesigning | awk -F'"' '/"Developer ID Application: /{print $2}')
  [[ -n "$identity" && "$identity" != *$'\n'* ]] || { echo "Need one valid Developer ID Application identity" >&2; exit 1; }
  xcrun notarytool history --keychain-profile ApplyNEU >/dev/null
  git diff --quiet HEAD && [[ "$(git rev-parse HEAD)" == "$(gh api repos/adityarvij/ApplyNEU/commits/main --jq .sha)" ]] || exit 1
  gh auth status >/dev/null
fi
PREVIEW_OUTPUT="$work" node --input-type=module <<'JS'
import {execFileSync} from 'node:child_process'
import {parseEnv} from 'node:util'
import {readFileSync} from 'node:fs'
const config=parseEnv(readFileSync('frontend/.env','utf8'))
const url=config.VITE_PROD_SUPABASE_URL
const key=config.VITE_PROD_SUPABASE_ANON_KEY
const ref='vhtfoqgssqsgqrlizfck'
if(url!=='https://'+ref+'.supabase.co') throw Error('Unexpected production project')
if(!key.startsWith('sb_publishable_')){
  const claims=JSON.parse(Buffer.from(key.split('.')[1],'base64url'))
  if(claims.role!=='anon'||claims.ref!==ref) throw Error('Expected production public key')
}
const api='https://applyneu-api.onrender.com'
execFileSync('bash',['scripts/preview-mac.sh'],{stdio:'inherit',env:{...process.env,VITE_API_URL:api,VITE_SUPABASE_URL:url,VITE_SUPABASE_ANON_KEY:key}})
JS
name=ApplyNEU-arm64.zip
app="$work/ApplyNEU.app"
ditto -x -k "$work/$name" "$work"
assets="$app/Contents/Resources/app/frontend/dist/assets"
grep -Fq https://applyneu-api.onrender.com "$assets"/*.js
grep -Fq vhtfoqgssqsgqrlizfck.supabase.co "$assets"/*.js
if grep -Fq localhost:8080 "$assets"/*.js; then exit 1; fi
codesign --verify --deep --strict "$app"
if "$check"; then echo "Production preview verified. Skipped notarization and publishing."; exit 0; fi
node --input-type=module - "$app" "$identity" <<'JS'
import {sign} from '@electron/osx-sign'
await sign({app:process.argv[2],identity:process.argv[3],platform:'darwin',hardenedRuntime:true,preAutoEntitlements:false,preEmbedProvisioningProfile:false})
JS
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent "$app" "$work/submit.zip"
xcrun notarytool submit "$work/submit.zip" --keychain-profile ApplyNEU --wait --output-format json > "$work/result.json"
cat "$work/result.json"
[[ "$(plutil -extract status raw "$work/result.json")" == Accepted ]]
xcrun stapler staple "$app"
xcrun stapler validate "$app"
spctl --assess --type execute --verbose "$app"
mkdir "$work/final"
zip="$work/final/$name"
ditto -c -k --keepParent "$app" "$zip"
tag="v$(node -p 'require("./package.json").version')"
gh release create "$tag" "$zip" --target "$(git rev-parse HEAD)" --title "ApplyNEU $tag for Apple silicon" --notes "Notarized Mac build. SHA-256: $(shasum -a 256 "$zip" | cut -d' ' -f1)"
curl -fsSL --retry 3 "https://github.com/adityarvij/ApplyNEU/releases/download/$tag/$name" -o "$work/download.zip"
cmp "$zip" "$work/download.zip"
sed -i '' '/<!-- preview-start -->/,/<!-- preview-end -->/d' website/index.html
sed -E -i '' "s@releases/download/[^/]+/@releases/download/$tag/@; s/Preview · Not notarized/Notarized by Apple/; s/This preview hasn’t been notarized by Apple, so macOS may block it./Confirm that you want to open ApplyNEU when prompted./" website/index.html
git add website/index.html
git commit -m "Link verified Mac release $tag" -- website/index.html
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin HEAD:main
