package com.greenindesign.gid;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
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
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.util.Collections;
import java.util.Set;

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
    s.setUserAgentString(s.getUserAgentString() + " GIDApp/3.3");
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
    setupBridge();
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return outside(r.getUrl()); }
    });
    web.setWebChromeClient(new Chrome());
    web.setDownloadListener((url, ua, cd, mime, len) -> openOutside(Uri.parse(url)));
    if (b != null) web.restoreState(b); else web.loadUrl(startUrl(getIntent()));
    GidMessaging.ensureChannel(this);
    GidMessaging.refreshToken(this);
  }

  // ---- window.GIDNative: only for https://gidmgmt.github.io, only its main frame ----
  static final Set<String> ORIGINS = Collections.singleton("https://" + HOST);
  private GidBridge bridge;
  private JavaScriptReplyProxy reply;   // the GID page that said hello last
  /** the page side: a small script the app adds to GID pages only (same calls as before, answered from a copy kept here) */
  static final String SHIM = "(function(){if(window.GIDNative||window.top!==window)return;var M=window.GIDNativeMsg;if(!M)return;"
    + "var c={info:{app:'gid',v:'3.3',push:false},notify:'default',token:''};"
    + "function post(o){try{M.postMessage(JSON.stringify(o));}catch(e){}}"
    + "M.onmessage=function(e){var d;try{d=JSON.parse(e.data);}catch(x){return;}"
    + "if(d.state){for(var k in d.state)c[k]=d.state[k];}"
    + "if(d.ev){if(d.ev==='notify')c.notify=d.val;if(d.ev==='token')c.token=d.val;try{window.GIDNativeEvent&&window.GIDNativeEvent(d.ev,d.val);}catch(x){}}};"
    + "window.GIDNative={info:function(){return JSON.stringify(c.info);},notifyState:function(){return c.notify;},"
    + "pushToken:function(){post({op:'token'});return c.token;},askNotify:function(){post({op:'askNotify'});},"
    + "setBadge:function(n){post({op:'badge',n:n|0});},saveFile:function(b,n,m){post({op:'save',b:b,n:n,m:m});return true;},"
    + "openExternal:function(u){post({op:'open',u:String(u)});},signIn:function(u){post({op:'signin',u:String(u)});}};post({op:'hello'});})();";

  private void setupBridge() {
    bridge = new GidBridge(this);
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return; // old WebView: GID works, without app extras
    WebViewCompat.addWebMessageListener(web, "GIDNativeMsg", ORIGINS, (view, message, sourceOrigin, isMainFrame, replyProxy) -> {
      if (!isMainFrame || !("https://" + HOST).equals(originStr(sourceOrigin))) return;
      try { onPageMessage(new JSONObject(message.getData() == null ? "{}" : message.getData()), replyProxy); } catch (Exception e) { }
    });
    WebViewCompat.addDocumentStartJavaScript(web, SHIM, ORIGINS);
  }
  private static String originStr(Object o) { return o == null ? "" : o.toString().replaceAll("/+$", ""); }

  private void onPageMessage(JSONObject m, JavaScriptReplyProxy r) {
    switch (m.optString("op")) {
      case "hello": reply = r; sendState(); break;
      case "token": bridge.pushToken(); sendState(); break;
      case "askNotify": bridge.askNotify(); break;
      case "badge": bridge.setBadge(m.optInt("n")); break;
      case "save": if (!bridge.saveFile(m.optString("b"), m.optString("n"), m.optString("m"))) toPage("save-failed", m.optString("n")); break;
      case "open": bridge.openExternal(m.optString("u")); break;
      case "signin": openSignIn(m.optString("u")); break;
    }
  }
  private void sendState() {
    try {
      JSONObject st = new JSONObject();
      st.put("info", new JSONObject(bridge.info()));
      st.put("notify", GidBridge.notifyState(this));
      st.put("token", getSharedPreferences("gid", MODE_PRIVATE).getString("fcm_token", ""));
      post(new JSONObject().put("state", st));
    } catch (Exception e) { }
  }
  private void post(JSONObject o) { runOnUiThread(() -> { try { if (reply != null) reply.postMessage(o.toString()); } catch (Exception e) { } }); }
  private void toPage(String ev, String val) { try { post(new JSONObject().put("ev", ev).put("val", val == null ? "" : val)); } catch (Exception e) { } }

  /** a pop-up tap opens GID on its page: only "#..." links inside GID */
  private static String hashOf(Intent i) {
    String u = i != null ? i.getStringExtra("url") : null;
    return (u != null && u.matches("^#[^\\s<>\"']*$")) ? u : "";
  }
  private String startUrl(Intent i) { String q = signInAnswer(i); return q.isEmpty() ? HOME + hashOf(i) : HOME + "?" + q; }

  // ---- 3.3: Continue with Google / Telegram. Google refuses its sign-in inside an app window, so it opens in the phone's browser
  // (a tab on top of GID). The GID website there hands the answer back with gidapp://signin?code=…&state=…
  // The answer alone opens nothing: the page takes it only when it asked for it itself (state) and still holds the secret half (PKCE).
  private void openSignIn(String url) {
    Uri u = Uri.parse(url);
    if (!"https".equals(u.getScheme()) || u.getUserInfo() != null || !("accounts.google.com".equals(u.getHost()) || "oauth.telegram.org".equals(u.getHost()))) return;
    Bundle tab = new Bundle(); tab.putBinder("android.support.customtabs.extra.SESSION", null);   // a browser tab on top of GID; a plain browser window where that is not possible
    Intent i = new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE).putExtras(tab);
    String b = browser(); if (b != null) i.setPackage(b);   // straight to the phone's browser: no other app may offer itself for this page
    try { startActivity(i); }
    catch (ActivityNotFoundException e) { Toast.makeText(this, "Install a browser (for example Chrome) first.", Toast.LENGTH_LONG).show(); }
  }
  /** the phone's own browser; Chrome when none is chosen; null = let Android ask */
  private String browser() {
    Intent any = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/")).addCategory(Intent.CATEGORY_BROWSABLE);
    ResolveInfo r = getPackageManager().resolveActivity(any, PackageManager.MATCH_DEFAULT_ONLY);
    if (r != null && r.activityInfo != null && !"android".equals(r.activityInfo.packageName) && !r.activityInfo.name.contains("Resolver")) return r.activityInfo.packageName;
    return getPackageManager().resolveActivity(any.setPackage("com.android.chrome"), 0) != null ? "com.android.chrome" : null;
  }
  /** "code=…&state=…" (or "error=…&state=…") of a gidapp://signin link, else "" */
  private static String signInAnswer(Intent i) {
    Uri u = i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0 ? null : i.getData();
    if (u == null || !u.isHierarchical() || !"gidapp".equals(u.getScheme()) || !"signin".equals(u.getHost())) return "";
    String state = u.getQueryParameter("state"), code = u.getQueryParameter("code"), err = u.getQueryParameter("error");
    if (state == null || !state.matches("app\\.[\\w-]{20,100}") || (code == null && err == null) || (code != null && code.length() > 2000)) return "";
    return (code != null ? "code=" + Uri.encode(code) : "error=" + Uri.encode(err.length() > 60 ? "failed" : err)) + "&state=" + Uri.encode(state);
  }

  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    String q = signInAnswer(i);
    if (!q.isEmpty() && web != null) {   // the open page checks it; a page that is not ready yet gets it with its address
      web.evaluateJavascript("window.GID_OAUTH?(GID_OAUTH.arrived?GID_OAUTH.arrived(" + GidBridge.js(q) + "):false):null", v -> {
        if ((v == null || "null".equals(v)) && web != null) web.loadUrl(HOME + "?" + q);
      });
      return;
    }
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

  static boolean gidOrigin(String origin) {
    try { Uri u = Uri.parse(origin); return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && (u.getPort() == -1 || u.getPort() == 443); }
    catch (Exception e) { return false; }
  }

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
  void event(String name, String value) { toPage(name, value); }

  @Override public void onBackPressed() {
    if (web != null && web.canGoBack()) web.goBack(); else moveTaskToBack(true);
  }
  @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); if (web != null) web.saveState(o); }
  @Override protected void onResume() { super.onResume(); live = this; if (web != null) web.onResume(); }
  @Override protected void onPause() { if (web != null) web.onPause(); CookieManager.getInstance().flush(); super.onPause(); }
  @Override protected void onDestroy() { if (live == this) live = null; if (web != null) { web.destroy(); web = null; } super.onDestroy(); }
}
