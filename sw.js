// sw.js 是 Service Worker：页面切到后台时，它还能帮我们把通知发出来，
// 并处理“点通知回到 App”这件事。它不能在浏览器被系统彻底杀掉后自己醒来，
// 这是网页 App 和原生 App 的根本区别。

self.addEventListener("install", (event) => {
  // 新版本装好后立刻接管，不用等旧页面全部关掉。
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// 页面通过 postMessage 把“要弹的通知”交给这里统一发送。
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "show-notification") return;
  event.waitUntil(
    self.registration.showNotification(data.title || "课程任务提醒", {
      body: data.body || "",
      icon: "icon.svg",
      badge: "icon.svg",
      tag: data.tag || "course-reminder",
      renotify: true,
      data: { url: data.url || "./" },
    })
  );
});

// 用户点通知时：如果 App 页面还开着就切过去，没有就新打开。
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "./";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) return client.focus();
        }
        if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
        return undefined;
      })
  );
});
