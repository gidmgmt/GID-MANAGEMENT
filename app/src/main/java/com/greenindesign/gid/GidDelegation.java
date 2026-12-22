package com.greenindesign.gid;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;
import android.os.Bundle;
import com.google.androidbrowserhelper.trusted.DelegationService;

/** GID: shows GID's web pop-ups as notifications of this app.
 *  2.6: on Android 8+ every pop-up goes to the channel "GID alerts" with HIGH importance, so it shows as a banner at the top
 *  of the screen with sound (Android's default channel only puts it quietly in the notification panel), and the
 *  home-screen icon number is refreshed. Any problem falls back to the normal way, and nothing can stop the app. */
public class GidDelegation extends DelegationService {
  static final String CHANNEL = "gid_alerts";

  @Override public boolean onNotifyNotificationWithChannel(String tag, int id, Notification n, String channel) {
    boolean ok = false;
    try { ok = showHigh(tag, id, n); } catch (Throwable t) { ok = false; }
    if (!ok) { try { ok = super.onNotifyNotificationWithChannel(tag, id, n, channel); } catch (Throwable t) { ok = false; } }
    if (ok) GidBadge.refresh(this);
    return ok;
  }

  private boolean showHigh(String tag, int id, Notification n) {
    if (Build.VERSION.SDK_INT < 26) return false;
    NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    if (nm == null || !nm.areNotificationsEnabled()) return false;
    if (nm.getNotificationChannel(CHANNEL) == null) {
      NotificationChannel ch = new NotificationChannel(CHANNEL, "GID alerts", NotificationManager.IMPORTANCE_HIGH);
      ch.setDescription("Approvals, tasks and chat messages from GID");
      ch.enableVibration(true); ch.setShowBadge(true); ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
      nm.createNotificationChannel(ch);
    }
    Notification.Builder b = Notification.Builder.recoverBuilder(this, n);
    b.setChannelId(CHANNEL);
    b.setCategory(Notification.CATEGORY_MESSAGE);
    b.setAutoCancel(true);
    try { b.setNumber(nm.getActiveNotifications().length + 1); } catch (Throwable t) { }
    nm.notify(tag, id, b.build());
    return true;
  }

  @Override public void onCancelNotification(String tag, int id) {
    try { super.onCancelNotification(tag, id); } catch (Throwable t) { }
    GidBadge.refresh(this);
  }
  @Override public Bundle onGetSmallIconBitmap() {
    try { return super.onGetSmallIconBitmap(); } catch (Throwable t) { return new Bundle(); }
  }
  @Override public int onGetSmallIconId() {
    try { return super.onGetSmallIconId(); } catch (Throwable t) { return -1; }
  }
}
