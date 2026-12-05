// SPDX-License-Identifier: Apache-2.0
// 在 Web Worker 里跑「离线阅读」固件（WebAssembly）。存储放在 IndexedDB，首次启动从 /seed 复制。
// Runs the Offline Reading firmware (WebAssembly) in a Web Worker. Storage lives in IndexedDB
// and is copied from /seed on first boot.
'use strict';

const W = 684, H = 1216;
// 16 级灰度：纸白与目录里其他模拟器一致（#d8d8d8），墨黑略带暖。
// 16 gray levels: paper white matches the other catalog simulators (#d8d8d8); ink black is slightly warm.
const PAPER = [216, 216, 216], INK = [34, 33, 32];
const palette = new Uint32Array(16);
for (let i = 0; i < 16; i++) {
  const c = PAPER.map((p, k) => Math.round(INK[k] + (p - INK[k]) * i / 15));
  palette[i] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
}

let M = null, DATA = '/data', noPersist = false, gen = 0, lastLight = -1, lastInfo = '', lastSleep = -1, dirty = false, syncing = false, restarting = false;

function post(type, data = {}, transfer) { self.postMessage({ type, ...data }, transfer || []); }

function syncfs(populate) {
  return new Promise(resolve => M.FS.syncfs(populate, err => { if (err) console.warn('[sim] syncfs', err); resolve(); }));
}

function copyTree(from, to) {
  const { FS } = M;
  for (const name of FS.readdir(from)) {
    if (name === '.' || name === '..') continue;
    const src = `${from}/${name}`, dst = `${to}/${name}`;
    if (FS.isDir(FS.stat(src).mode)) {
      try { FS.mkdir(dst); } catch {}
      copyTree(src, dst);
    } else {
      FS.writeFile(dst, FS.readFile(src));
    }
  }
}

function poll() {
  if (!M || restarting) return;
  if (M._web_restart_requested()) { restart(); return; }
  const next = M._web_poll_frame(gen);
  if (next) {
    gen = next;
    const ptr = M._web_view_buffer();
    const src = new Uint8Array(M.wasmMemory.buffer, ptr, W * H);
    const out = new Uint32Array(W * H);
    for (let i = 0; i < out.length; i++) out[i] = palette[src[i] & 15];
    post('frame', { width: W, height: H, pixels: out.buffer }, [out.buffer]);
    dirty = true;
  }
  if (M._web_metalio_light) {
    const light = M._web_metalio_light();
    if (light !== lastLight) { lastLight = light; post('light', { level: light & 15, warmth: light >> 4 }); }
  }
  const info = M.UTF8ToString(M._web_refresh_info());
  const sleep = M._web_sleep_state();
  if (info !== lastInfo || sleep !== lastSleep) {
    lastInfo = info; lastSleep = sleep;
    const [mode, phases, ms, count] = info.split('|');
    post('status', { mode, phases: +phases, ms: +ms, count: +count, sleep });
  }
}

async function persist() {
  if (!M || syncing || !dirty || noPersist) return;
  syncing = true; dirty = false;
  await syncfs(false);
  syncing = false;
}

async function restart() {
  restarting = true;
  await syncfs(false);
  post('restart');
}

self.onmessage = async ({ data }) => {
  if (data.type === 'boot') return boot(data);
  if (!M) return;
  switch (data.type) {
    case 'touch': M._web_touch(data.down ? 1 : 0, data.x | 0, data.y | 0); break;
    case 'key': M._web_key(data.key | 0, data.down ? 1 : 0); break;
    case 'power': M._web_power(); break;
    // 无名：电源键、音量键、截图键按住与松开。/ Metalio: press and release power, volume and screenshot keys.
    case 'side': if (M._web_metalio_key) M._web_metalio_key(data.bit | 0, data.down ? 1 : 0); break;
    case 'card': M._web_card(data.present ? 1 : 0); break;
    // 截图脚本用：往机身或 TF 卡里写一个文件（比如只含一个词的词库）。/ For the image script: write a file into storage or the TF card (e.g. a one-word dictionary).
    case 'file': { const path = DATA + data.path; let dir = ''; for (const part of path.split('/').slice(1, -1)) { dir += '/' + part; try { M.FS.mkdir(dir); } catch {} } M.FS.writeFile(path, new Uint8Array(data.bytes));
      // 这样的文件只为截图用，也可能大到浏览器存不下：之后不再保存到浏览器。/ Such files are only for images and may be too large for browser storage: stop saving to it from now on.
      noPersist = true; break; }
    case 'realtime': M._web_set_realtime(data.on ? 1 : 0); break;
    case 'sync': await syncfs(false); post('synced'); break;
    case 'reset': {
      // 清空持久存储，下次启动重新从 /seed 复制。/ Wipe persistent storage; the next boot copies /seed again.
      restarting = true;
      const req = indexedDB.deleteDatabase(DATA);
      req.onsuccess = req.onerror = req.onblocked = () => post('restart');
      break;
    }
  }
};

// 模拟 TF 卡上的词库（只含自带书里的词），压缩下载后解开。下载失败时没有词库，查词会提示缺少词库。
// The simulated TF card's dictionary (only the words in the built-in books), downloaded compressed and unpacked.
// If the download fails there is no dictionary, and look-up says it is missing.
async function installDictionary(href) {
  try {
    const res = await fetch(href);
    if (!res.ok) throw new Error(res.status);
    let bytes = new Uint8Array(await res.arrayBuffer());
    // 有的服务器已替浏览器解压（Content-Encoding: gzip）。/ Some servers have the browser unpack it already (Content-Encoding: gzip).
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    for (const dir of ['/sdcard', '/sdcard/dict']) { try { M.FS.mkdir(DATA + dir); } catch {} }
    M.FS.writeFile(DATA + '/sdcard/dict/offline.dict', bytes);
  } catch (e) { console.warn('dictionary not installed', e); }
}

async function boot({ base, device, version = '' }) {
  DATA = `/sor-${device === 'metalio' ? 'metalio' : 'pico'}`;
  // 文件名带固件版本，换版后浏览器不会用旧缓存。/ Firmware files carry the version so a new release skips stale caches.
  const url = p => { const u = new URL(p, base); if (version) u.searchParams.set('v', version); return u.href; };
  importScripts(url('reader.js'));
  M = await createReader({
    locateFile: p => url(p),
    mainScriptUrlOrBlob: url('reader.js'),
    print: t => console.log('[fw]', t),
    printErr: t => console.log('[fw]', t),
    preRun: [m => {
      m.FS.mkdir(DATA);
      m.FS.mount(m.IDBFS, {}, DATA);
      m.ENV.SIM_DATA = DATA;
      m.addRunDependency('idbfs');
      m.FS.syncfs(true, () => m.removeRunDependency('idbfs'));
    }],
  });
  const { FS } = M;
  const safeReaddir = dir => { try { return FS.readdir(dir).filter(n => n !== '.' && n !== '..' && FS.isFile(FS.stat(dir + '/' + n).mode)); } catch { return []; } };
  // 首次启动复制初始内容；固件换版时重新复制自带的书、字体和说明书（覆盖同名文件，阅读进度和设置保留）。
  // First boot copies the initial content; a new firmware version copies the built-in books, fonts and guide
  // again (same-name files are replaced; reading progress and settings stay).
  let seeded = null;
  try { seeded = FS.readFile(DATA + '/.seeded', { encoding: 'utf8' }); } catch {}
  if (seeded !== (version || '1')) {
    // 自带的书和字体可能换过：先清掉机身里旧的（网页里不能往机身传文件，这里只有自带内容）。
    // The built-in books and fonts may have changed: clear the old ones first (the web cannot transfer files into internal storage, so only built-in content lives here).
    if (seeded !== null) for (const dir of ['/flash/books', '/flash/fonts']) for (const name of safeReaddir(DATA + dir)) FS.unlink(DATA + dir + '/' + name);
    copyTree('/seed', DATA);
    await installDictionary(url('offline.dict.gz'));
    FS.writeFile(DATA + '/.seeded', version || '1');
    await syncfs(false);
  }
  M._web_start();
  setInterval(poll, 30);
  setInterval(persist, 3000);
  post('ready', { firstBoot: seeded === null });
}
