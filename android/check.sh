# opens the trial build on the emulator and plays with it. pictures are a bonus: a stuck screenshot never fails the check
mkdir -p screens
P=com.threewinone.boardgames.demo
again() { for i in 1 2 3 4 5 6; do timeout 60 "$@" && return 0; sleep 5; done; return 1; }
shot() { timeout 25 adb shell screencap -p /sdcard/s.png && timeout 25 adb pull /sdcard/s.png screens/$1.png || echo "no picture $1"; }
timeout 20 adb shell settings put global hide_error_dialogs 1
sleep 30
again adb install -r android/app/build/outputs/apk/debug/app-debug.apk
again adb shell am start -W -n $P/com.threewinone.boardgames.MainActivity
sleep 20
PID=$(again adb shell pidof $P | tr -d '\r'); echo "pid $PID"
again adb forward tcp:9222 localabstract:webview_devtools_remote_$PID
npm i --no-save --silent ws@8.18.0
R=0; timeout 150 node android/check.js || R=1
shot 1-trial
timeout 20 adb shell input keyevent BACK; sleep 3; shot 2-back
timeout 20 adb logcat -d | grep -E "AndroidRuntime|Uncaught" | tail -20
[ "$(again adb shell pidof $P | tr -d '\r')" = "$PID" ] && echo "PASS still running" || { echo "FAIL the app closed"; R=1; }
exit $R
