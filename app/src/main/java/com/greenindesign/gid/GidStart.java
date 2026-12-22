package com.greenindesign.gid;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;

/** GID 2.3: on Android 13+ asks once for notification permission, then opens GID. Never blocks the app. */
public class GidStart extends Activity {
  private static final String PERM = "android.permission.POST_NOTIFICATIONS";

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    try {
      SharedPreferences sp = getSharedPreferences("gid", MODE_PRIVATE);
      if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(PERM) != PackageManager.PERMISSION_GRANTED
          && !sp.getBoolean("asked", false)) {
        sp.edit().putBoolean("asked", true).apply();
        requestPermissions(new String[]{PERM}, 7);
        return;
      }
    } catch (Throwable t) { /* never stop the app */ }
    openGid();
  }

  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { openGid(); }

  private void openGid() {
    try {
      Intent i = new Intent(this, com.google.androidbrowserhelper.trusted.LauncherActivity.class);
      Intent src = getIntent();
      if (src != null && src.getData() != null) { i.setAction(Intent.ACTION_VIEW); i.setData(src.getData()); }
      startActivity(i);
    } catch (Throwable t) { /* nothing */ }
    finish();
  }
}
