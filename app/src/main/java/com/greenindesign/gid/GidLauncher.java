package com.greenindesign.gid;

import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

/** GID 2.5: the home-screen activity.
 *  1. Android 13+: asks "Allow notifications?" until the person answers once (then opens GID whatever the answer).
 *  2. Always opens GID in Google Chrome when it is installed (pop-ups need Chrome).
 *  3. Closes itself once GID shows, so tapping the icon later always works. */
public class GidLauncher extends LauncherActivity {
  private static final String PERM = "android.permission.POST_NOTIFICATIONS";
  private boolean waitingForAnswer, twaStarted;
  private int tries;

  private boolean needAsk() {
    try {
      return Build.VERSION.SDK_INT >= 33 && checkSelfPermission(PERM) != PackageManager.PERMISSION_GRANTED
          && !getSharedPreferences("gid", MODE_PRIVATE).getBoolean("answered", false);
    } catch (Throwable t) { return false; }
  }

  @Override protected void onCreate(android.os.Bundle b) {
    super.onCreate(b);
    // opening GID = the waiting pop-ups have been seen: clear the icon number (it comes back with the next pop-up), off the main path
    final android.content.Context app = getApplicationContext();
    new Thread(() -> { try { GidBadge.set(app, 0); } catch (Throwable t) { } }).start();
  }

  @Override protected boolean shouldLaunchImmediately() {
    if (!needAsk()) return true;
    waitingForAnswer = true;
    askSoon();
    return false;
  }

  /** ask once the screen is really showing (asking too early can be skipped by Android) */
  private void askSoon() {
    new Handler(Looper.getMainLooper()).postDelayed(() -> {
      try { if (!isFinishing()) requestPermissions(new String[]{PERM}, 7); else openGid(); }
      catch (Throwable t) { openGid(); }
    }, 400);
  }

  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
    boolean answered = r != null && r.length > 0;
    if (!answered && ++tries < 3) { askSoon(); return; }   // Android cancelled the question: ask again
    try { if (answered) getSharedPreferences("gid", MODE_PRIVATE).edit().putBoolean("answered", true).apply(); } catch (Throwable t) { }
    openGid();
  }

  private void openGid() { if (waitingForAnswer) { waitingForAnswer = false; launchTwa(); } }

  @Override protected void launchTwa() { twaStarted = true; super.launchTwa(); }

  @Override protected void onStop() {
    super.onStop();
    try { if (twaStarted && !isChangingConfigurations() && !isFinishing()) finish(); } catch (Throwable t) { }
  }

  @Override protected TwaLauncher createTwaLauncher() {
    for (String pkg : new String[]{"com.android.chrome", "com.chrome.beta"}) {
      try { getPackageManager().getPackageInfo(pkg, 0); return new TwaLauncher(this, pkg); }
      catch (PackageManager.NameNotFoundException e) { /* try next */ }
      catch (Throwable t) { break; }
    }
    return super.createTwaLauncher();
  }
}
