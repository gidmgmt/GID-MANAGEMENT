package com.greenindesign.gid;

import android.content.pm.PackageManager;
import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

/** GID 2.3: always opens GID in Google Chrome when it is installed (pop-up notifications need Chrome),
 *  even if another browser (Brave, Huawei Browser...) is the phone's default. */
public class GidLauncher extends LauncherActivity {
  @Override protected TwaLauncher createTwaLauncher() {
    String[] pkgs = {"com.android.chrome", "com.chrome.beta"};
    for (String p : pkgs) {
      try { getPackageManager().getPackageInfo(p, 0); return new TwaLauncher(this, p); }
      catch (PackageManager.NameNotFoundException e) { /* try next */ }
      catch (Throwable t) { break; }
    }
    return super.createTwaLauncher();
  }
}
