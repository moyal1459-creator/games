# opens the trial build on the emulator, plays with it and keeps pictures
mkdir -p screens
P=com.threewinone.boardgames.demo
again() { for i in 1 2 3 4 5 6; do "$@" && return 0; sleep 5; adb wait-for-device; done; return 1; }
shot() { again adb shell screencap -p /sdcard/s.png && again adb pull /sdcard/s.png screens/$1.png; }
adb shell settings put global hide_error_dialogs 1
sleep 30
again adb install -r android/app/build/outputs/apk/debug/app-debug.apk
again adb shell am start -W -n $P/com.threewinone.boardgames.MainActivity
sleep 20
shot 1-home
PID=$(adb shell pidof $P | tr -d '\r'); echo "pid $PID"
again adb forward tcp:9222 localabstract:webview_devtools_remote_$PID
npm i --no-save --silent ws@8.18.0
R=0; node android/check.js || R=1
sleep 3; shot 2-trial
again adb shell input tap 540 2150; sleep 3; shot 3-tap
again adb shell input keyevent BACK; sleep 3; shot 4-back
adb logcat -d | grep -E "AndroidRuntime|Uncaught" | tail -20
adb shell pidof $P || R=1
exit $R
