package com.greenindesign.gid;

import android.app.Notification;
import android.os.Bundle;
import com.google.androidbrowserhelper.trusted.DelegationService;

/** GID 2.3: shows GID's web pop-ups as notifications of this app. Any problem is caught so the app never stops. */
public class GidDelegation extends DelegationService {
  @Override public boolean onNotifyNotificationWithChannel(String tag, int id, Notification n, String channel) {
    boolean ok;
    try { ok = super.onNotifyNotificationWithChannel(tag, id, n, channel); } catch (Throwable t) { ok = false; }
    if (ok) GidBadge.refresh(this);
    return ok;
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
