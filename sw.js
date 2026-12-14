// sw.js — অ্যাপ হিসেবে ইন্সটল ও অফলাইনে সাইটের কাঠামো খোলার জন্য
// নেটওয়ার্ক আগে (network-first): নেট থাকলে সবসময় নতুন ফাইল আসবে, না থাকলে সেভ করা কপি দেখাবে।
// Google Sheet-এর ডেটা (অন্য ডোমেইন) কখনো সেভ হয় না — রেজাল্ট সবসময় লাইভ আসে।
const CACHE = "sotota-app-v2";
const SHELL = ["./", "index.html", "portal.html", "notices.html", "notices-data.js", "style.css", "script.js", "config.js",
               "SolaimanLipi.woff", "manifest.json", "logo.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if(req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if(res && res.ok){ const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match("index.html")))
  );
});
