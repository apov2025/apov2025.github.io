// SPDX-License-Identifier: Apache-2.0
// 旧版固件页面曾在这里注册 Service Worker；模拟器已移到设备页面，这个版本只负责把自己注销。
// The old firmware page registered a service worker here; the simulator now lives on the device pages, so
// this version only unregisters itself.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.registration.unregister()));
