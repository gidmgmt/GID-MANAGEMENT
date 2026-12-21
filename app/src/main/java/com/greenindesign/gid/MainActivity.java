package com.greenindesign.gid;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

// GID app for Android: opens the live GID Management System site in a full-screen window.
// Location (site reports), camera/gallery (photos) and file downloads (PDF/Excel) work inside it.
public class MainActivity extends Activity {
  static final String HOME = "https://gidmgmt.github.io/GID-MANAGEMENT/";
  static final String HOST = "gidmgmt.github.io";
  WebView web;
  ValueCallback<Uri[]> fileCb;
  Uri camUri;
  GeolocationPermissions.Callback geoCb; String geoOrigin;
  PermissionRequest micReq;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setGeolocationEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setUserAgentString(s.getUserAgentString() + " GIDAndroid/1.0");
    web.addJavascriptInterface(new Bridge(), "GIDAndroid");

    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
        return true; // Telegram, maps, Google Drive links open in their own apps
      }
    });

    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
        if (!origin.contains(HOST)) { cb.invoke(origin, false, false); return; }
        if (has(Manifest.permission.ACCESS_FINE_LOCATION)) { cb.invoke(origin, true, false); return; }
        geoCb = cb; geoOrigin = origin;
        requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 1);
      }
      // voice messages in GID Chat: the page asks for the microphone; allow it only for the GID site, after Android's own question
      @Override public void onPermissionRequest(final PermissionRequest r) {
        runOnUiThread(() -> {
          boolean ours = r.getOrigin() != null && HOST.equals(r.getOrigin().getHost());
          boolean audio = java.util.Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE);
          if (!ours || !audio) { r.deny(); return; }
          if (has(Manifest.permission.RECORD_AUDIO)) { r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); return; }
          if (micReq != null) micReq.deny();
          micReq = r;
          requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 3);
        });
      }
      @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (micReq == r) micReq = null; }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (fileCb != null) fileCb.onReceiveValue(null);
        fileCb = cb;
        if (!has(Manifest.permission.CAMERA)) requestPermissions(new String[]{Manifest.permission.CAMERA}, 2);
        Intent pick = p.createIntent();
        if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        Intent chooser = Intent.createChooser(pick, "Choose");
        if (has(Manifest.permission.CAMERA)) {
          try {
            File dir = new File(getCacheDir(), "cam"); dir.mkdirs();
            File f = new File(dir, "photo-" + System.currentTimeMillis() + ".jpg");
            camUri = FileProvider.getUriForFile(MainActivity.this, "com.greenindesign.gid.files", f);
            Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            cam.putExtra(MediaStore.EXTRA_OUTPUT, camUri);
            cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
          } catch (Exception e) { camUri = null; }
        }
        try { startActivityForResult(chooser, 10); } catch (Exception e) { fileCb = null; return false; }
        return true;
      }
    });

    web.setDownloadListener((url, ua, cd, mime, len) -> {
      String name = URLUtil.guessFileName(url, cd, mime);
      if (url.startsWith("blob:") || url.startsWith("data:")) {
        // PDFs and Excel files made by the app: read the file in the page and hand it to save()
        web.evaluateJavascript("(function(){fetch('" + url + "').then(r=>r.blob()).then(b=>{var f=new FileReader();" +
          "f.onload=function(){GIDAndroid.save(f.result.split(',')[1]," + js(name) + ",b.type||" + js(mime) + ");};f.readAsDataURL(b);});})()", null);
      } else {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) { }
      }
    });

    if (b != null) web.restoreState(b); else web.loadUrl(HOME);
  }

  static String js(String s) { return "'" + (s == null ? "" : s.replace("\\", "\\\\").replace("'", "\\'")) + "'"; }
  boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

  class Bridge {
    @JavascriptInterface public void save(String b64, String name, String mime) {
      try {
        byte[] data = Base64.decode(b64, Base64.DEFAULT);
        if (name == null || name.isEmpty()) name = "GID-file";
        Uri out;
        if (Build.VERSION.SDK_INT >= 29) {
          ContentValues cv = new ContentValues();
          cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
          cv.put(MediaStore.Downloads.MIME_TYPE, mime);
          out = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
          try (OutputStream o = getContentResolver().openOutputStream(out)) { o.write(data); }
        } else {
          File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS); dir.mkdirs();
          File f = new File(dir, name);
          try (FileOutputStream o = new FileOutputStream(f)) { o.write(data); }
          out = FileProvider.getUriForFile(MainActivity.this, "com.greenindesign.gid.files", f);
        }
        final Uri open = out; final String fn = name, mt = mime;
        runOnUiThread(() -> {
          Toast.makeText(MainActivity.this, "Saved to Downloads: " + fn, Toast.LENGTH_LONG).show();
          try { Intent v = new Intent(Intent.ACTION_VIEW); v.setDataAndType(open, mt); v.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); startActivity(v); } catch (Exception e) { }
        });
      } catch (Exception e) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, "Could not save the file", Toast.LENGTH_LONG).show());
      }
    }
  }

  @Override protected void onActivityResult(int req, int res, Intent data) {
    if (req != 10 || fileCb == null) { super.onActivityResult(req, res, data); return; }
    Uri[] result = null;
    if (res == RESULT_OK) {
      if (data != null && data.getClipData() != null) {
        int n = data.getClipData().getItemCount(); result = new Uri[n];
        for (int i = 0; i < n; i++) result[i] = data.getClipData().getItemAt(i).getUri();
      } else if (data != null && data.getData() != null) result = new Uri[]{data.getData()};
      else if (camUri != null) result = new Uri[]{camUri};
    }
    fileCb.onReceiveValue(result); fileCb = null;
  }

  @Override public void onRequestPermissionsResult(int req, String[] p, int[] g) {
    if (req == 1 && geoCb != null) {
      boolean ok = g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED;
      geoCb.invoke(geoOrigin, ok, false); geoCb = null;
    }
    if (req == 3 && micReq != null) {
      boolean ok = g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED;
      if (ok) micReq.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else micReq.deny();
      micReq = null;
    }
  }

  @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }

  @Override public void onBackPressed() {
    // Phone Back goes through the app (closes windows, goes back a page); exits only at the start
    if (web.canGoBack()) web.goBack(); else super.onBackPressed();
  }
}
