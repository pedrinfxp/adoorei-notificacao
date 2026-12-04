/* Service worker — suporta Web Push real (APNs / iOS background) e fallback local */

const activeTimers = new Set();
let activeBatchResolve = null;

function clearScheduledTimers() {
  for (const id of activeTimers) {
    clearTimeout(id);
  }
  activeTimers.clear();
  if (activeBatchResolve) {
    activeBatchResolve();
    activeBatchResolve = null;
  }
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

/* Web Push real (acorda o iPhone mesmo com o app fechado ou tela bloqueada) */
self.addEventListener("push", (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || "🥳 Piscou, sorriu, a venda saiu";
  const body = payload.body || "Nova Venda: Pix - R$ 44,80";
  const tag = payload.tag || `adoorei-${Date.now()}`;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      icon: payload.icon || "/icons/icon-192.png",
      badge: payload.badge || "/icons/icon-192.png",
      data: { url: payload.url || "/" },
    })
  );
});

/* Fallback local quando o app está aberto */
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || !data.type) return;

  if (data.type === "SHOW_NOTIFICATION") {
    const { title, options } = data.payload;
    event.waitUntil(
      self.registration.showNotification(title, {
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        ...options,
      })
    );
    return;
  }

  if (data.type === "CANCEL_BATCH") {
    clearScheduledTimers();
    return;
  }

  if (data.type === "SCHEDULE_BATCH") {
    clearScheduledTimers();
    const items = Array.isArray(data.payload?.items) ? data.payload.items : [];
    if (items.length === 0) return;

    const batchPromise = new Promise((resolve) => {
      activeBatchResolve = resolve;
      let remaining = items.length;

      const finishOne = () => {
        remaining -= 1;
        if (remaining <= 0) {
          activeBatchResolve = null;
          resolve();
        }
      };

      for (const item of items) {
        const delayMs = Math.max(0, Number(item.delayMs) || 0);
        const id = setTimeout(() => {
          activeTimers.delete(id);
          self.registration
            .showNotification(item.title, {
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              ...item.options,
            })
            .catch(() => {})
            .finally(finishOne);
        }, delayMs);
        activeTimers.add(id);
      }
    });

    event.waitUntil(batchPromise);
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) return clients[0].focus();
      return self.clients.openWindow(targetUrl);
    })
  );
});
