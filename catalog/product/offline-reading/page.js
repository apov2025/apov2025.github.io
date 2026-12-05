// SPDX-License-Identifier: Apache-2.0
// 「离线阅读」固件页：只有图文介绍。试用固件在小纸和 Metalio 的设备页面（embed.js）。
// Offline Reading firmware page: text and images only. The firmware is tried on the Read Pico and Metalio
// device pages (embed.js).
import './lang.js?v=1';
// 旧版本页在这里注册过 Service Worker：让它更新成会自我注销的版本。/ Older versions registered a service worker here; update it to the self-unregistering version.
navigator.serviceWorker?.getRegistration('./').then(r=>r?.update()).catch(()=>{});
