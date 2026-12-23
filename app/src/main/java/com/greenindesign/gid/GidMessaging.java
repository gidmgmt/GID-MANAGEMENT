package com.greenindesign.gid;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/** GID 3.0: pop-ups straight from Google's alert service (Firebase Cloud Messaging). The GID server sends a data message
 *  {title, body, url, tag, n, test}; this shows it as a banner with sound in the channel "GID alerts" and sets the icon number. */
public class GidMessaging extends FirebaseMessagingService {
  static final String CHANNEL = "gid_alerts";

  static boolean available(Context c) {
    try { return !FirebaseApp.getApps(c).isEmpty() || FirebaseApp.initializeApp(c) != null; } catch (Throwable t) { return false; }
  }

  static void refreshToken(Context c) {
    try {
      if (!available(c)) return;
      FirebaseMessaging.getInstance().getToken().addOnSuccessListener(t -> saveToken(c, t));
    } catch (Throwable t) { }
  }

  static void saveToken(Context c, String t) {
    if (t == null || t.isEmpty()) return;
    android.util.Log.i("GID", "push address ready (" + t.length() + " chars)");
    String old = c.getSharedPreferences("gid", Context.MODE_PRIVATE).getString("fcm_token", "");
    c.getSharedPreferences("gid", Context.MODE_PRIVATE).edit().putString("fcm_token", t).apply();
    MainActivity m = MainActivity.live;
    if (m != null && !t.equals(old)) m.event("token", t);
  }

  @Override public void onNewToken(String t) { saveToken(this, t); }

  static void ensureChannel(Context c) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager nm = c.getSystemService(NotificationManager.class);
    if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
    NotificationChannel ch = new NotificationChannel(CHANNEL, "GID alerts", NotificationManager.IMPORTANCE_HIGH);
    ch.setDescription("Approvals, tasks and chat messages from GID");
    ch.enableVibration(true);
    ch.setVibrationPattern(new long[]{0, 200, 100, 200});
    ch.setShowBadge(true);
    ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
        new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
    ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
    nm.createNotificationChannel(ch);
  }

  private static String cut(String s, int n) { s = s == null ? "" : s; return s.length() > n ? s.substring(0, n - 1) + "…" : s; }

  @Override public void onMessageReceived(RemoteMessage msg) {
    Map<String, String> d = msg.getData();
    // 3.2: a quiet number update (the person read alerts or chat somewhere else): no pop-up, only the icon number
    if ("1".equals(d.get("quiet"))) {
      int q = 0; try { q = Math.max(0, Integer.parseInt(d.get("n"))); } catch (Exception e) { return; }
      if (q == 0) { try { NotificationManagerCompat.from(this).cancelAll(); } catch (Exception e) { } }
      GidBadge.set(this, q);
      MainActivity mq = MainActivity.live; if (mq != null) mq.event("push", "");
      return;
    }
    String title = cut(d.get("title"), 120), body = cut(d.get("body"), 400), url = d.get("url"), tag = cut(d.get("tag"), 120);
    if (title.isEmpty() && msg.getNotification() != null) { title = cut(msg.getNotification().getTitle(), 120); body = cut(msg.getNotification().getBody(), 400); }
    if (title.isEmpty()) title = "GID Management System";
    if (url == null || !url.matches("^#[^\\s<>\"']*$")) url = "#notifications";
    int n = -1; try { n = Integer.parseInt(d.get("n")); } catch (Exception e) { }
    boolean test = "true".equals(d.get("test"));
    ensureChannel(this);
    Intent open = new Intent(this, MainActivity.class).putExtra("url", url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    int id = tag.isEmpty() ? (int) (System.currentTimeMillis() & 0x7fffffff) : (tag.hashCode() & 0x7fffffff);
    PendingIntent pi = PendingIntent.getActivity(this, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
        .setSmallIcon(R.drawable.ic_notification)
        .setColor(0xFF2E8B3A)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setCategory(NotificationCompat.CATEGORY_MESSAGE)
        .setDefaults(NotificationCompat.DEFAULT_ALL)
        .setAutoCancel(true)
        .setContentIntent(pi);
    if (n >= 0) b.setNumber(n);
    try { NotificationManagerCompat.from(this).notify(tag.isEmpty() ? null : tag, id, b.build()); } catch (SecurityException e) { }
    if (n >= 0) GidBadge.set(this, n); else GidBadge.refresh(this);
    MainActivity m = MainActivity.live;
    if (m != null) m.event(test ? "push-test" : "push", url);
  }
}
