#!/bin/bash
# GID 3.0 app test on a real Android 14 emulator with Google Play services.
# Fails the build if GID crashes, does not show the GID sign-in page inside the app, or does not reopen.
set -u
APK=app/build/outputs/apk/release/app-release.apk
OUT=test-out; mkdir -p $OUT
PKG=com.greenindesign.gid
fail() { echo "TEST FAILED: $1"; adb logcat -d > $OUT/logcat.txt; grep -iE "GID|$PKG|FATAL|AndroidRuntime|chromium" $OUT/logcat.txt | tail -60; adb exec-out screencap -p > $OUT/fail.png; exit 1; }
resumed() { adb shell dumpsys activity activities | grep -m1 -E "mResumedActivity|topResumedActivity" ; }
shot() { adb exec-out screencap -p > $OUT/$1.png; }
ui() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml $OUT/ui.xml >/dev/null 2>&1; }
gidpage() { for k in 1 2 3 4; do ui; grep -qiE "Sign in|Create account|Demo passkey|Management System" $OUT/ui.xml && return 0; sleep 5; done; return 1; }
launch() { adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n $PKG/.MainActivity; }

adb wait-for-device; until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 2; done; sleep 60
adb logcat -c
adb install -r "$APK" || fail "install"
# 1. open from the home-screen icon: GID's own window, the GID sign-in page inside it
launch; sleep 20; R=$(resumed)
if ! echo "$R" | grep -q "$PKG/.MainActivity"; then echo "first open went to: $R (test phone still settling), opening again"; launch; sleep 15; R=$(resumed); fi
shot 1-open; echo "open: $R"
echo "$R" | grep -q "$PKG/.MainActivity" || fail "GID did not open its own window"
gidpage || fail "GID sign-in page not shown inside the app"
# 2. the page sees the app (window.GIDNative) — the app logs when Google gave the pop-up address
sleep 10; adb logcat -d | grep -q "GID.*push address ready" && echo "push address: ready" || echo "push address: not yet (test phone without Google account is fine)"
# 3. Home, then tap the icon again: same GID comes back
adb shell input keyevent KEYCODE_HOME; sleep 3
launch; sleep 6; shot 2-back; R=$(resumed); echo "back from home: $R"
echo "$R" | grep -q "$PKG/.MainActivity" || fail "tapping the icon again did not bring GID back"
# 4. Android closed GID in the background, then tap the icon
adb shell am kill $PKG; adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell am force-stop $PKG; sleep 1
launch; sleep 20; shot 3-after-closed; R=$(resumed); echo "after closed: $R"
echo "$R" | grep -q "$PKG/.MainActivity" || fail "GID did not open after Android closed it"
gidpage || fail "GID page not shown after reopening"
# 4b. 3.3: an answer nobody asked for comes back from a browser: GID stays on its sign-in page
adb shell "am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'gidapp://signin?code=fake&state=app.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'"
sleep 8; shot 4-answer; R=$(resumed); echo "after a sign-in answer: $R"
echo "$R" | grep -q "$PKG/.MainActivity" || fail "the sign-in answer did not open GID"
gidpage || fail "GID page not shown after a sign-in answer"
# 4c. Continue with Telegram opens the browser (only when the website shows the button to the app)
XY=$(tr '>' '\n' < $OUT/ui.xml | grep -m1 "Continue with Telegram" | grep -oE 'bounds="[^"]*"' | grep -oE '[0-9]+' | tr '\n' ' ')
if [ -z "$XY" ]; then echo "sign-in buttons: not shown by the website yet"; else
  set -- $XY; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); sleep 12; shot 5-telegram; R=$(resumed); echo "after Continue with Telegram: $R"
  echo "$R" | grep -q "com.android.chrome" || fail "Continue with Telegram did not open the browser"
  launch; sleep 5
fi
# 4d. the answer comes when Android has closed GID meanwhile
adb shell am force-stop $PKG; sleep 1
adb shell "am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'gidapp://signin?code=fake&state=app.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'"
sleep 15; R=$(resumed); echo "sign-in answer, GID was closed: $R"
echo "$R" | grep -q "$PKG/.MainActivity" || fail "the sign-in answer did not start GID"
gidpage || fail "GID page not shown after starting with a sign-in answer"
# 5. phone Back on the start page leaves GID without closing it badly
adb shell input keyevent KEYCODE_BACK; sleep 2
# 6. no crash at any time
adb logcat -d > $OUT/logcat.txt
grep -E "FATAL EXCEPTION" -A8 $OUT/logcat.txt | grep -q "$PKG" && fail "GID crashed (see logcat)"
echo "ALL ANDROID TESTS PASSED"
