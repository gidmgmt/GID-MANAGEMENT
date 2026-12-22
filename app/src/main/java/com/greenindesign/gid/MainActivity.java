package com.greenindesign.gid;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.core.content.FileProvider;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/** GID 3.0: GID's own app (no Chrome). The GID website runs inside this WebView; window.GIDNative (GidBridge)
 *  gives it pop-ups (Firebase), the icon number and file saving. Camera, gallery, location and microphone are asked
 *  from Android the first time the page needs them, and only for the GID site. */
public class MainActivity extends Activity {
  static final String HOST = "gidmgmt.github.io";
  static final String HOME = "https://gidmgmt.github.io/GID-MANAGEMENT/";
  static MainActivity live;           // the open GID window (null when closed), so pop-ups can tell the page
  WebView web;
  private ValueCallback<Uri[]> fileCb;
  private Uri camUri;
  private PermissionRequest pendingPerm;
  private GeolocationPermissions.Callback geoCb;
  private String geoOrigin;
  private static final int RQ_FILE = 11, RQ_PERM = 12, RQ_GEO = 13, RQ_NOTIFY = 14;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    live = this;
    web = new WebView(this);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setGeolocationEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(true);
    s.setSupportMultipleWindows(false);
    s.setLoadWithOverviewMode(true);
    s.setUseWideViewPort(true);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    s.setUserAgentString(s.getUserAgentString() + " GIDApp/3.0");
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
    web.addJavascriptInterface(new GidBridge(this), "GIDNative");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return outside(r.getUrl()); }
    });
    web.setWebChromeClient(new Chrome());
    web.setDownloadListener((url, ua, cd, mime, len) -> openOutside(Uri.parse(url)));
    if (b != null) web.restoreState(b); else web.loadUrl(startUrl(getIntent()));
    GidMessaging.ensureChannel(this);
    GidMessaging.refreshToken(this);
  }

  /** a pop-up tap opens GID on its page: only "#..." links inside GID */
  private static String hashOf(Intent i) {
    String u = i != null ? i.getStringExtra("url") : null;
    return (u != null && u.matches("^#[^\\s<>\"']*$")) ? u : "";
  }
  private String startUrl(Intent i) { return HOME + hashOf(i); }

  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    String h = hashOf(i);
    if (!h.isEmpty() && web != null) web.evaluateJavascript("location.hash=" + GidBridge.js(h) + ";", null);
  }

  /** links inside GID stay in the app; everything else (Google Drive files, maps, phone numbers) opens outside */
  private boolean outside(Uri u) {
    String scheme = u.getScheme() == null ? "" : u.getScheme();
    if ("https".equals(scheme) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/GID-MANAGEMENT")) return false;
    if ("blob".equals(scheme) || "data".equals(scheme) || "about".equals(scheme)) return true; // files go through GIDNative.saveFile
    openOutside(u);
    return true;
  }
  void openOutside(Uri u) {
    String scheme = u.getScheme() == null ? "" : u.getScheme();
    if (!scheme.equals("https") && !scheme.equals("http") && !scheme.equals("tel") && !scheme.equals("mailto") && !scheme.equals("geo")) return;
    try { startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (ActivityNotFoundException e) { }
  }

  static boolean gidOrigin(String origin) { return origin != null && origin.startsWith("https://" + HOST); }

  class Chrome extends WebChromeClient {
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
      if (fileCb != null) fileCb.onReceiveValue(null);
      fileCb = cb;
      String[] types = p.getAcceptTypes();
      boolean images = false, any = types == null || types.length == 0;
      for (String t : types == null ? new String[0] : types) { if (t == null || t.isEmpty() || t.startsWith("image")) images = true; if (t == null || t.isEmpty() || "*/*".equals(t)) any = true; }
      Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
      pick.setType(any ? "*/*" : (types.length == 1 ? types[0] : "*/*"));
      if (!any && types.length > 1) pick.putExtra(Intent.EXTRA_MIME_TYPES, types);
      if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
      List<Intent> extra = new ArrayList<>();
      camUri = null;
      if ((images || any) && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
        try {
          File dir = new File(getCacheDir(), "camera"); dir.mkdirs();
          File f = File.createTempFile("gid-", ".jpg", dir);
          camUri = FileProvider.getUriForFile(MainActivity.this, "com.greenindesign.gid.files", f);
          Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, camUri)
              .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
          extra.add(cam);
        } catch (Exception e) { camUri = null; }
      } else if (images && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
        requestPermissions(new String[]{Manifest.permission.CAMERA}, RQ_PERM); // next time the camera is offered too
      }
      Intent chooser = Intent.createChooser(pick, "GID");
      if (!extra.isEmpty()) chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, extra.toArray(new Intent[0]));
      try { startActivityForResult(chooser, RQ_FILE); } catch (Exception e) { fileCb = null; cb.onReceiveValue(null); return false; }
      return true;
    }

    @Override public void onPermissionRequest(PermissionRequest r) {
      runOnUiThread(() -> {
        if (!gidOrigin(r.getOrigin().toString())) { r.deny(); return; }
        List<String> need = new ArrayList<>();
        for (String res : r.getResources()) {
          if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) need.add(Manifest.permission.RECORD_AUDIO);
          if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) need.add(Manifest.permission.CAMERA);
        }
        List<String> missing = new ArrayList<>();
        for (String n : need) if (checkSelfPermission(n) != PackageManager.PERMISSION_GRANTED) missing.add(n);
        if (missing.isEmpty()) { r.grant(r.getResources()); return; }
        if (pendingPerm != null) pendingPerm.deny();
        pendingPerm = r;
        requestPermissions(missing.toArray(new String[0]), RQ_PERM);
      });
    }

    @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
      if (!gidOrigin(origin)) { cb.invoke(origin, false, false); return; }
      if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) { cb.invoke(origin, true, false); return; }
      geoCb = cb; geoOrigin = origin;
      requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, RQ_GEO);
    }
  }

  @Override protected void onActivityResult(int rq, int res, Intent data) {
    super.onActivityResult(rq, res, data);
    if (rq != RQ_FILE || fileCb == null) return;
    Uri[] out = null;
    if (res == RESULT_OK) {
      if (data != null && data.getClipData() != null) {
        int n = data.getClipData().getItemCount(); out = new Uri[n];
        for (int k = 0; k < n; k++) out[k] = data.getClipData().getItemAt(k).getUri();
      } else if (data != null && data.getData() != null) out = new Uri[]{data.getData()};
      else if (camUri != null) out = new Uri[]{camUri};
    }
    fileCb.onReceiveValue(out);
    fileCb = null;
  }

  void askNotify() {
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
      requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, RQ_NOTIFY);
    else event("notify", GidBridge.notifyState(this));
  }

  @Override public void onRequestPermissionsResult(int rq, String[] p, int[] r) {
    boolean ok = r.length > 0; for (int x : r) if (x != PackageManager.PERMISSION_GRANTED) ok = false;
    if (rq == RQ_PERM && pendingPerm != null) { if (ok) pendingPerm.grant(pendingPerm.getResources()); else pendingPerm.deny(); pendingPerm = null; }
    if (rq == RQ_GEO && geoCb != null) {
      boolean any = false; for (int x : r) if (x == PackageManager.PERMISSION_GRANTED) any = true;
      geoCb.invoke(geoOrigin, any, false); geoCb = null;
    }
    if (rq == RQ_NOTIFY) { event("notify", GidBridge.notifyState(this)); GidMessaging.refreshToken(this); }
  }

  /** tell the page something happened: window.GIDNativeEvent(name, value) */
  void event(String name, String value) {
    runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.GIDNativeEvent&&window.GIDNativeEvent(" + GidBridge.js(name) + "," + GidBridge.js(value == null ? "" : value) + ");", null); });
  }

  @Override public void onBackPressed() {
    if (web != null && web.canGoBack()) web.goBack(); else moveTaskToBack(true);
  }
  @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); if (web != null) web.saveState(o); }
  @Override protected void onResume() { super.onResume(); live = this; if (web != null) web.onResume(); }
  @Override protected void onPause() { if (web != null) web.onPause(); CookieManager.getInstance().flush(); super.onPause(); }
  @Override protected void onDestroy() { if (live == this) live = null; if (web != null) { web.destroy(); web = null; } super.onDestroy(); }
}
