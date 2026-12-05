// Reink 手机壳机型表。以后加机型（比如 iPhone 18 / 18 Pro）只要在这里加一项，
// 再放一张屏幕窗口是透明的手机壳图到 cases/；机型多于一个时页面会自动出现切换按钮。
window.REINK_DEVICES = [
  {
    id: 'c3-iphone17pro',
    label: { en: 'iPhone 17 Pro', zh: 'iPhone 17 Pro' },
    caseImage: 'cases/reink-c3-iphone17pro.png',   // 1000×1600，来自 apov.sg 的 Reink Studio（reink17pro.png 缩小）
    caseAspect: 1000 / 1600,
    // 透明屏幕窗口在图里的位置，按整张图的比例。用 alpha 通道量的：2500×4000 原图上 x 669–1836、y 1747–3375
    window: { x: 669 / 2500, y: 1747 / 4000, w: 1168 / 2500, h: 1629 / 4000 },
    panel: { w: 552, h: 768 },                       // 3.98 寸，238 ppi
    palette: 'bwry',                                 // 黑白红黄四色
    refresh: 'bwryFlash',                            // 全屏闪刷
  },
];
