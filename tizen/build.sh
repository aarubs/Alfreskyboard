#!/usr/bin/env bash
# Builds AlfreSkyBoard.wgt for Samsung Smart TVs and (optionally) installs it.
# Requires Tizen Studio (with the "TV Extensions" + Samsung Certificate Extension) and a signing profile.
#   ./build.sh                       -> build only
#   ./build.sh 192.168.1.50          -> build, connect to the TV at that IP, install and launch
set -e
cd "$(dirname "$0")"
TIZEN="${TIZEN:-$HOME/tizen-studio/tools/ide/bin/tizen}"
SDB="${SDB:-$HOME/tizen-studio/tools/sdb}"
PROFILE="${PROFILE:-AlfreSkyBoardProfile}"   # name of your certificate profile in Certificate Manager

rm -rf build && mkdir -p build/app
cp -r ../www/* build/app/
rm -f build/app/img/_testlogo.png
cp config.xml icon.png build/app/

"$TIZEN" package -t wgt -s "$PROFILE" -- build/app -o build
echo "Built: $(ls build/*.wgt)"

if [ -n "$1" ]; then
  "$SDB" connect "$1"
  TARGET=$("$SDB" devices | awk 'NR>1 && $1 ~ /:/ {print $3; exit}')
  "$TIZEN" install -n "$(basename build/*.wgt)" -t "$TARGET" -- "$(pwd)/build"
  "$TIZEN" run -p AlfreSky01.AlfreSkyBoard -t "$TARGET"
fi
