set -e
mkdir -p screens
P=com.threewinone.boardgames.demo
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -W -n $P/com.threewinone.boardgames.MainActivity
sleep 12
adb exec-out screencap -p > screens/1-home.png
adb forward tcp:9222 localabstract:webview_devtools_remote_$(adb shell pidof $P | tr -d '\r')
npm i --no-save --silent playwright-core@1.49.1
R=0; node android/check.js || R=1
sleep 2; adb exec-out screencap -p > screens/2-trial.png
adb shell input keyevent BACK; sleep 2; adb exec-out screencap -p > screens/3-back.png
adb logcat -d | grep -iE "AndroidRuntime|chromium.*(error|Uncaught)" | tail -20 || true
adb shell pidof $P
exit $R
