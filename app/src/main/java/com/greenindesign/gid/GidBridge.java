package com.greenindesign.gid;

import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** What the GID page may ask the app to do. Messages arrive only from the GID site's main frame
 *  (MainActivity: WebViewCompat.addWebMessageListener with the origin https://gidmgmt.github.io), never from other sites or frames. */
public class GidBridge {
  private final MainActivity a;
  GidBridge(MainActivity a) { this.a = a; }

  static String js(String s) { return JSONObject.quote(s == null ? "" : s); }

  static String notifyState(Context c) {
    if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) {
      if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED
          && !c.getSharedPreferences("gid", Context.MODE_PRIVATE).getBoolean("asked_notify", false)) return "default";
      return "denied";
    }
    return "granted";
  }

  public String info() {
    try {
      JSONObject o = new JSONObject();
      o.put("app", "gid"); o.put("v", "3.0"); o.put("push", GidMessaging.available(a));
      return o.toString();
    } catch (Exception e) { return "{}"; }
  }

  public String notifyState() { return notifyState(a); }

  public void askNotify() {
    a.getSharedPreferences("gid", Context.MODE_PRIVATE).edit().putBoolean("asked_notify", true).apply();
    a.runOnUiThread(a::askNotify);
  }

  /** the Firebase address of this phone ("" until Google has given one; then GIDNativeEvent("token", t) follows) */
  public String pushToken() {
    GidMessaging.refreshToken(a);
    return a.getSharedPreferences("gid", Context.MODE_PRIVATE).getString("fcm_token", "");
  }

  public void setBadge(int n) { GidBadge.set(a, n); }

  /** a file made by GID (PDF, Excel, ZIP...) → Downloads, then opened */
  public boolean saveFile(String b64, String name, String mime) {
    try {
      if (b64 == null || b64.length() > 60_000_000) return false;           // about 45 MB at most
      String m = mime == null ? "" : mime.toLowerCase();
      if (!(m.equals("application/pdf") || m.startsWith("image/") || m.equals("application/zip") || m.equals("text/csv")
          || m.equals("application/json") || m.startsWith("application/vnd.openxmlformats") || m.equals("application/vnd.ms-excel")
          || m.startsWith("text/plain"))) return false;                      // never an app or a script
      byte[] data = Base64.decode(b64, Base64.DEFAULT);
      String safe = (name == null ? "GID-file" : name).replaceAll("[\\\\/:*?\"<>|\\n\\r]+", "_");
      if (safe.length() > 120) safe = safe.substring(safe.length() - 120);
      String type = mime == null || mime.isEmpty() ? "application/octet-stream" : mime;
      Uri uri;
      if (Build.VERSION.SDK_INT >= 29) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
        v.put(MediaStore.Downloads.MIME_TYPE, type);
        v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/GID");
        uri = a.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (uri == null) return false;
        try (OutputStream o = a.getContentResolver().openOutputStream(uri)) { o.write(data); }
      } else {
        File dir = new File(a.getCacheDir(), "files"); dir.mkdirs();
        File f = new File(dir, safe);
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(data); }
        uri = FileProvider.getUriForFile(a, "com.greenindesign.gid.files", f);
      }
      final Uri open = uri; final String t = type;
      a.runOnUiThread(() -> {
        try {
          Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(open, t)
              .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
          a.startActivity(Intent.createChooser(i, safeTitle()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) { }
      });
      return true;
    } catch (Throwable e) { return false; }
  }
  private static String safeTitle() { return "Open with"; }

  public void openExternal(String url) {
    try { Uri u = Uri.parse(url); a.runOnUiThread(() -> a.openOutside(u)); } catch (Exception e) { }
  }
}
