#!/bin/bash
# GID Android app test on a real Android 14 emulator with Google Play + Chrome.
# Fails the build if GID crashes, does not ask for notifications, or does not open in Chrome.
set -u
APK=app/build/outputs/apk/release/app-release.apk
OUT=test-out; mkdir -p $OUT
fail() { echo "TEST FAILED: $1"; adb logcat -d > $OUT/logcat.txt; grep -iE "greenindesign|GrantPermission|permission|TwaLauncher|LauncherActivity|FATAL" $OUT/logcat.txt | tail -60; adb exec-out screencap -p > $OUT/fail.png; exit 1; }
resumed() { adb shell dumpsys activity activities | grep -m1 -E "mResumedActivity|topResumedActivity" ; }
shot() { adb exec-out screencap -p > $OUT/$1.png; }
tap_text() { # tap a button by its text
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml $OUT/ui.xml >/dev/null 2>&1
  b=$(python3 - "$1" <<'PY'
import re,sys
s=open('test-out/ui.xml',encoding='utf-8',errors='ignore').read()
for m in re.finditer(r'<node [^>]*>',s):
  n=m.group(0)
  t=re.search(r' text="([^"]*)"',n); bd=re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n)
  if t and bd and t.group(1).strip().lower()==sys.argv[1].lower():
    x1,y1,x2,y2=map(int,bd.groups()); print((x1+x2)//2,(y1+y2)//2); break
PY
)
  [ -n "$b" ] && adb shell input tap $b && return 0; return 1; }

# let the test phone finish starting (its permission app updates itself in the first minute after boot)
adb wait-for-device; until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 2; done; sleep 75
adb logcat -c
adb install -r "$APK" || fail "install"
adb shell pm list packages | grep -q com.android.chrome || fail "Chrome missing on test phone"
# 1. first open from the home-screen icon
adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n com.greenindesign.gid/.GidLauncher
sleep 6; shot 1-first-open; R=$(resumed); echo "after open: $R"
echo "$R" | grep -qi permissioncontroller || fail "Android did not ask 'Allow notifications?'"
tap_text "Allow" || fail "Allow button not found"
sleep 20; shot 2-after-allow; R=$(resumed); echo "after allow: $R"
adb shell dumpsys package com.greenindesign.gid | grep -q "POST_NOTIFICATIONS: granted=true" || fail "notification permission not granted"
echo "$R" | grep -q com.android.chrome || fail "GID did not open in Chrome"
# test phone's Chrome is brand new: get past its welcome screens (a staff phone has done this already)
for t in "Use without an account" "No thanks" "No, thanks" "Got it" "Accept & continue" "Done"; do tap_text "$t" && sleep 4; done
sleep 15; R=$(resumed)
# a brand-new Chrome sometimes goes back to the home screen after its welcome pages: tap the GID icon again, as a person would
if echo "$R" | grep -q nexuslauncher; then echo "after Chrome welcome: home screen, tapping GID again"
  adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n com.greenindesign.gid/.GidLauncher; sleep 15; R=$(resumed); fi
shot 2b-gid-loaded; echo "gid page: $R"
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml $OUT/ui.xml >/dev/null 2>&1
echo "$R" | grep -qi "CustomTab\|TrustedWeb\|webapps" || fail "GID page did not open as the app (got: $R)"
grep -qiE "Sign in|Demo passkey|Create account|GID" $OUT/ui.xml || fail "GID sign-in screen not visible"
# 2. go Home and tap the icon again: GID must come back
adb shell input keyevent KEYCODE_HOME; sleep 3
adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n com.greenindesign.gid/.GidLauncher
sleep 8; shot 3-back-from-home; R=$(resumed); echo "back from home: $R"
echo "$R" | grep -q com.android.chrome || fail "tapping the icon again did not bring GID back"
# 3. the phone closed Chrome in the background, then tap the icon (no question this time, straight to Chrome)
adb shell input keyevent KEYCODE_HOME; sleep 2
adb shell am force-stop com.android.chrome; sleep 1
adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n com.greenindesign.gid/.GidLauncher
sleep 15; shot 4-after-chrome-closed; R=$(resumed); echo "second open: $R"
echo "$R" | grep -q com.android.chrome || fail "second open did not show GID in Chrome"
# 4. no crash at any time
adb logcat -d > $OUT/logcat.txt
grep -E "FATAL EXCEPTION|AndroidRuntime" -A8 $OUT/logcat.txt | grep -q "com.greenindesign.gid" && fail "GID crashed (see logcat)"
echo "ALL ANDROID TESTS PASSED"
