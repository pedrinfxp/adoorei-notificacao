/* Service worker — dispara notificações estilo Adoorei (inclusive em background curto no iOS via waitUntil) */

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

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || !data.type) return;

  if (data.type === "SHOW_NOTIFICATION") {
    const { title, options } = data.payload;
    event.waitUntil(
      self.registration.showNotification(title, {
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        requireInteraction: false,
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
              requireInteraction: false,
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
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) return clients[0].focus();
      return self.clients.openWindow("/");
    })
  );
});
