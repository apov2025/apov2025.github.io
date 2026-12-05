// SPDX-License-Identifier: Apache-2.0
// GitHub Pages 不能设置响应头，而「离线阅读」固件模拟器的多线程需要 SharedArrayBuffer（跨源隔离）。
// 这个 Service Worker 只给带 ?firmware=1 打开的页面补上 COOP/COEP；平常访问设备页面不受影响。
// 页面里的同源资源（固件 Worker、模型、图片）都补上同样的头，隔离后的页面才能加载它们。
// GitHub Pages cannot set response headers, but the Offline Reading simulator's threads need SharedArrayBuffer
// (cross-origin isolation). This service worker adds COOP/COEP only to pages opened with ?firmware=1; ordinary
// visits to device pages are unaffected. Same-origin resources (firmware worker, models, images) get the same
// headers so the isolated page can load them.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.cache === 'only-if-cached' && r.mode !== 'same-origin') return;
  if (url.origin !== self.location.origin) return;
  if (r.mode === 'navigate' && url.searchParams.get('firmware') !== '1') return;
  e.respondWith(fetch(r).then(res => {
    if (res.status === 0) return res;
    const headers = new Headers(res.headers);
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
    headers.set('Cross-Origin-Resource-Policy', 'same-origin');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  }));
});
