const CACHE_NAME = "cau-archive-med-pwa-v11";
const PRECACHE_URLS = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./badge-cau-v2.png"];
const VAPID_PUBLIC_KEY = "BNc-IEv68cwSEp0h4_UMwR4i0-DMg4-gxU6KLrM5_80t05fPdgECRR_hdD0LcBZap3NObZ8hhESvCf_MCSuLmto";

function buildScopeUrl(action) {
  const act = action || "updates";
  return new URL(`?open=${encodeURIComponent(act)}`, self.registration.scope).href;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
  );
});

self.addEventListener("push", (event) => {
  let data = {
    title: "CAU Archive 새 알림",
    body: "새로운 실명 채팅 또는 공지가 도착했습니다.",
    tag: "cau-archive-push",
    action: "updates"
  };
  if (event.data) {
    try {
      const parsed = event.data.json();
      data = Object.assign(data, parsed || {});
    } catch (e) {
      try {
        const txt = event.data.text();
        if (txt) data.body = txt;
      } catch (_) {}
    }
  }
  const targetAction = data.action || "updates";
  const targetUrl = buildScopeUrl(targetAction);

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      const hasFocusedClient = clientList.some(
        (c) => c.focused && c.url && c.url.startsWith(self.registration.scope)
      );
      if (hasFocusedClient && targetAction === "chat") return;

      return self.registration.showNotification(data.title || "CAU Archive 알림", {
        body: data.body || "",
        icon: "./icon-192.png",
        badge: "./badge-cau-v2.png",
        tag: data.tag || "cau-archive-push",
        renotify: true,
        vibrate: [180, 80, 180],
        data: { action: targetAction, url: targetUrl }
      });
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const payload = (event.notification && event.notification.data) || {};
  const action = payload.action || "updates";
  const openUrl = buildScopeUrl(action);

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      const scopeClients = clientList.filter(
        (c) => c.url && c.url.startsWith(self.registration.scope) && "focus" in c
      );
      if (scopeClients.length > 0) {
        const target = scopeClients[0];
        target.postMessage({ type: "CAU_NOTIF_CLICK", action });
        return target.focus();
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(openUrl);
      }
    })
  );
});

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const out = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) out[i] = rawData.charCodeAt(i);
  return out;
}

self.addEventListener("pushsubscriptionchange", (event) => {
  if (!VAPID_PUBLIC_KEY) return;
  event.waitUntil(
    self.registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    }).catch(() => {})
  );
});
