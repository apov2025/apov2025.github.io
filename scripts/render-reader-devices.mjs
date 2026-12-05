// SPDX-License-Identifier: Apache-2.0
// 渲染「离线阅读」的设备图：在小纸和 Metalio 设备页面里运行真实固件，截下正面。
// Render the Offline Reading device images: run the real firmware on the Read Pico and Metalio device pages
// and capture the front.
//
//   pico-front.webp      固件页：小纸在《梦溪笔谈》里划了一句线，底栏照常显示。/ Firmware page: Read Pico with a sentence highlighted in Mengxi Bitan and the usual bottom bar.
//   metalio-front.webp   固件页：Metalio 在《时间机器》（最小字号）一页上录音（录音面板是示意，固件还没有）。
//                        Firmware page: Metalio recording on a page of The Time Machine (the panel is a mock-up; the firmware has no recording yet).
//   pico-library.webp, metalio-library.webp   设备页启动前的海报：开机的书库。/ Device-page posters before starting: the library at boot.
//
//   node scripts/render-reader-devices.mjs   (需要网站跑在 / needs the site on http://localhost:8790)
import {chromium} from '/Users/Ke/side_projects/obook5_3d_model/node_modules/@playwright/test/index.mjs';
import fs from 'node:fs';

const SITE = 'http://localhost:8790';
const DIR = 'catalog/product/offline-reading/media/';
// 书库里每一行的位置（屏幕像素）。/ Library row positions (screen pixels).
const ROW = [178, 269, 361];
const browser = await chromium.launch({channel: 'chrome'});

async function open(device) {
  const page = {pico: 'mindreset-read-pico', metalio: 'metalio-eink4-plus-47'}[device];
  const c = await browser.newContext({viewport: {width: 1300, height: 1000}, deviceScaleFactor: 2});
  const p = await c.newPage();
  await p.route('https://cloud.umami.is/**', r => r.abort());
  await p.addInitScript(() => localStorage.setItem('catalog-language', 'zh-CN'));
  await p.goto(`${SITE}/catalog/product/${page}/`);
  await p.click('.reader-sim-start');
  await p.waitForURL(/firmware=1/);
  await p.waitForFunction(() => window.__readerSim?.ready, null, {timeout: 90000});
  await p.waitForTimeout(3000);
  return {p, close: () => c.close()};
}
const wait = (p, ms) => p.waitForTimeout(ms);
const tap = (p, x, y) => p.evaluate(([x, y]) => window.__readerSim.tap(x, y), [x, y]);
async function nextPages(p, n) { for (let i = 0; i < n; i++) { await tap(p, 600, 700); await wait(p, 1500); } }

async function capture(p, name) {
  await p.addStyleTag({content: '.reader-sim-stage{width:420px!important;height:600px!important;margin:0 auto}.reader-sim-tools,.reader-sim-status,.viewer-fullscreen-toggle{display:none!important}'});
  await wait(p, 800);
  const url = await p.evaluate(async () => {
    const v = window.__readerSim.viewer; v.setBackground('#ffffff'); v.setView('front');
    await new Promise(r => requestAnimationFrame(r)); v.render();
    return v.canvas.toDataURL('image/webp', .9);
  });
  fs.writeFileSync(DIR + name, Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', DIR + name);
}

// 录音示意：用固件脚注卡的样式。/ Recording mock-up in the style of the firmware's footnote card.
async function drawRecording(p) {
  await p.evaluate(async () => {
    const font = new FontFace('ZhenKai', 'url(/scripts/simple-offline-reading-wasm/build/metalio/fonts/%E9%9C%9E%E9%B9%9C%E8%87%BB%E6%A5%B7.ttf)');
    document.fonts.add(await font.load());
    const v = window.__readerSim.viewer, g = v.screen.getContext('2d');
    // 和固件的脚注卡一样（main/annotations/reader_note_ui.c）：贴屏幕底边，顶上一条细线，30 号字，行高 38，左右留 30。
    // Same as the firmware's footnote card (main/annotations/reader_note_ui.c): on the bottom edge, a hairline on top,
    // size-30 text, 38 px lines, 30 px side padding.
    const PAPER = '#d8d8d8', INK = '#222120', HAIRLINE = '#5b5b5b', W = 684, H = 1216, PAD = 30, TEXT = 30, LINE = 38;
    const lines = 2, height = 20 + lines * LINE + 24, top = H - height;
    g.fillStyle = PAPER; g.fillRect(0, top, W, height);
    g.fillStyle = HAIRLINE; g.fillRect(PAD, top, W - 2 * PAD, 1);
    g.fillStyle = INK; g.textBaseline = 'top'; g.font = `${TEXT}px ZhenKai`;
    const y1 = top + 20, y2 = y1 + LINE;
    g.beginPath(); g.arc(PAD + 8, y1 + TEXT / 2, 8, 0, Math.PI * 2); g.fill();
    g.fillText('记录想法中', PAD + 26, y1);
    g.textAlign = 'right'; g.fillText('0:12', W - PAD, y1); g.textAlign = 'left';
    g.fillText('再按录音键结束', PAD, y2);
    v.refreshScreen();
  });
}

{ // 小纸：书库海报；再到《梦溪笔谈》卷一第 2 页划一句。/ Read Pico: library poster; then highlight a sentence on page 2 of Mengxi Bitan.
  const {p, close} = await open('pico');
  await capture(p, 'pico-library.webp');
  await tap(p, 200, ROW[0]); await wait(p, 3000);
  await nextPages(p, 2);
  // 笔模式下长按“自此遂失「奏告」之名，册文皆为「正祠」。”约 0.7 秒划线。/ In pen mode, long-press the sentence for about 0.7 s to highlight it.
  await p.evaluate(() => window.__readerSim.touch(true, 450, 352)); await wait(p, 700);
  await p.evaluate(() => window.__readerSim.touch(false, 450, 352)); await wait(p, 2500);
  await capture(p, 'pico-front.webp');
  await close();
}
{ // Metalio：书库海报，再到《时间机器》一页叠上录音示意。/ Metalio: library poster, then the recording mock-up over a page of The Time Machine.
  const {p, close} = await open('metalio');
  await capture(p, 'metalio-library.webp');
  await tap(p, 200, ROW[1]); await wait(p, 3000);
  // 英文用最小字号 40：点中央偏下打开阅读设置，点“40”，再点正文关掉。/ English uses the smallest size, 40: open reading settings, tap "40", tap the text to close.
  await tap(p, 342, 1000); await wait(p, 2500);
  await tap(p, 95, 581); await wait(p, 3000);  // Metalio 的设置面板多了前光两行，字号一行更靠上。/ Metalio's panel has two frontlight rows, so the size row sits higher.
  await tap(p, 342, 300); await wait(p, 2500);
  await nextPages(p, 2);
  await p.evaluate(() => window.__readerSim.freeze(true));
  await drawRecording(p);
  await capture(p, 'metalio-front.webp');
  await close();
}
await browser.close();
