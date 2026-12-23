package com.greenindesign.gid;

import android.app.NotificationManager;
import android.content.Context;
import android.net.Uri;
import android.os.Bundle;

/** GID 2.6: the number on the GID home-screen icon = GID pop-ups waiting in the notification shade.
 *  Huawei / Honor launchers need their own call; other phones show the badge from the notifications themselves. */
final class GidBadge {
  private GidBadge() {}

  static void refresh(Context c) {
    int n = 0;
    try {
      NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
      if (nm != null) n = nm.getActiveNotifications().length;
    } catch (Throwable t) { /* keep 0 */ }
    set(c, n);
  }

  static String launcher(Context c) {
    try {
      android.content.Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
      if (i != null && i.getComponent() != null) return i.getComponent().getClassName();
    } catch (Throwable t) { }
    return "com.greenindesign.gid.MainActivity";
  }

  static void set(Context c, int n) {
    Bundle b = new Bundle();
    b.putString("package", c.getPackageName());
    b.putString("class", launcher(c)); // the home-screen activity (3.0 had the old app's name here, so Huawei showed no number)
    b.putInt("badgenumber", Math.max(0, n));
    // Samsung (and some other launchers): the older badge message; harmless where it is not used
    try {
      android.content.Intent i = new android.content.Intent("android.intent.action.BADGE_COUNT_UPDATE");
      i.putExtra("badge_count", Math.max(0, n)); i.putExtra("badge_count_package_name", c.getPackageName()); i.putExtra("badge_count_class_name", launcher(c));
      c.sendBroadcast(i);
    } catch (Throwable t) { }
    for (String host : new String[]{"com.huawei.android.launcher.settings", "com.hihonor.android.launcher.settings"}) {
      try { c.getContentResolver().call(Uri.parse("content://" + host + "/badge/"), "change_badge", null, b); }
      catch (Throwable t) { /* not this launcher */ }
    }
  }
}
