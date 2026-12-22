package com.greenindesign.gid;

import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

/** GID 2.5: the home-screen activity.
 *  1. Android 13+: asks once "Allow notifications?" (then opens GID whatever the answer).
 *  2. Always opens GID in Google Chrome when it is installed (pop-ups need Chrome). */
public class GidLauncher extends LauncherActivity {
  private static final String PERM = "android.permission.POST_NOTIFICATIONS";
  private boolean launched;

  @Override protected boolean shouldLaunchImmediately() {
    try {
      if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(PERM) != PackageManager.PERMISSION_GRANTED) {
        SharedPreferences sp = getSharedPreferences("gid", MODE_PRIVATE);
        if (!sp.getBoolean("asked", false)) {
          sp.edit().putBoolean("asked", true).apply();
          requestPermissions(new String[]{PERM}, 7);
          return false;
        }
      }
    } catch (Throwable t) { /* never block the app */ }
    return true;
  }

  private boolean twaStarted;

  @Override protected void launchTwa() { twaStarted = true; super.launchTwa(); }

  /** Once GID is showing in Chrome, this helper screen closes itself. Then tapping the GID icon later
   *  always works: it shows the open GID, or starts GID fresh if the phone closed Chrome in the background. */
  @Override protected void onStop() {
    super.onStop();
    try { if (twaStarted && !isChangingConfigurations() && !isFinishing()) finish(); } catch (Throwable t) { }
  }

  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
    if (!launched) { launched = true; launchTwa(); }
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
