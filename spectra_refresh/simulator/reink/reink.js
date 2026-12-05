// Reink C3 页面：选图 → 抖动成四色 → 在手机壳的透明窗口里播放全屏闪刷
(function () {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

  // ---------- 语言：和 InkJoy 页、apov 目录同一套（英文写在页面里，中文放 data-zh*；共用 catalog-language） ----------
  let LANG = 'en';
  try { if (localStorage.getItem('catalog-language') === 'zh-CN') LANG = 'zh-CN'; } catch (e) { /* 存储不可用时只在本次有效 */ }
  const tr = (en, zh) => (LANG === 'zh-CN' ? zh : en);
  const nm = s => (s && typeof s === 'object' ? tr(s.en, s.zh) : s);
  const langHooks = [];
  function applyLanguage(lang, persist) {
    LANG = lang === 'zh-CN' ? 'zh-CN' : 'en';
    if (persist) try { localStorage.setItem('catalog-language', LANG); } catch (e) { /* 同上 */ }
    document.documentElement.lang = LANG;
    document.title = tr('Reink Case C3 for iPhone 17 — Catalog by apov', 'Reink Case C3 for iPhone 17 — Catalog by apov');
    $$('[data-zh]').forEach(e => { if (e.dataset.en === undefined) e.dataset.en = e.innerHTML; e.innerHTML = tr(e.dataset.en, e.dataset.zh); });
    for (const a of ['title', 'aria-label', 'alt']) $$(`[data-zh-${a}]`).forEach(e => {
      if (!e.hasAttribute('data-en-' + a)) e.setAttribute('data-en-' + a, e.getAttribute(a) || '');
      e.setAttribute(a, tr(e.getAttribute('data-en-' + a), e.getAttribute('data-zh-' + a)));
    });
    $$('[data-language]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.language === LANG)));
    langHooks.forEach(f => f());
  }
  $$('[data-language]').forEach(b => b.addEventListener('click', () => applyLanguage(b.dataset.language, true)));

  // ---------- 示例图片 ----------
  // 照片来自 Unsplash（经 picsum.photos，Unsplash License），已按屏幕比例裁成 552×768；壁纸来自 apov.sg 的 Reink Studio
  const U = id => 'https://unsplash.com/photos/' + id;
  const PHOTOS = [
    { src: 'photos/flowers.jpg', title: { en: 'Orange flowers', zh: '橙色的花' }, credit: 'Cas Cornelissen', link: U('G2UTNecskWg') },
    { src: 'photos/taxis.jpg', title: { en: 'Yellow taxis', zh: '黄色出租车' }, credit: 'Andrew Ruiz', link: U('bI2j1olMXUA') },
    { src: 'photos/coffee.jpg', title: { en: 'Coffee on red', zh: '红底上的咖啡' }, credit: 'Justin Leibow', link: U('ZJsseAxEcqM') },
    { src: 'photos/puppy.jpg', title: { en: 'Black puppy', zh: '黑色小狗' }, credit: 'André Spieker', link: U('8wTPqxlnKM4') },
    { src: 'photos/tram.jpg', title: { en: 'Lisbon tram', zh: '里斯本电车' }, credit: 'POR7O', link: U('mS1pAG_bi5Y') },
    { src: 'photos/golden-gate.jpg', title: { en: 'Golden Gate Bridge (blue sky is out of gamut)', zh: '金门大桥（蓝天超出色域）' }, credit: 'Chris Brignola', link: U('n7n-nkadHRM') },
    ...[1, 2, 3, 4, 5].map(k => ({ src: `photos/studio-0${k}.jpg`, title: { en: `Reink Studio wallpaper ${k}`, zh: `Reink Studio 壁纸 ${k}` } })),
  ];
  const thumbTitle = p => (p.credit ? tr(`${p.title.en} · Photo: ${p.credit} (Unsplash)`, `${p.title.zh} · 摄影 ${p.credit}（Unsplash）`) : nm(p.title));

  // ---------- 机型和刷新状态 ----------
  const canvas = $('#screen'), ctx = canvas.getContext('2d');
  const work = document.createElement('canvas'), wctx = work.getContext('2d', { willReadFrequently: true });
  // src：面板原生分辨率的这一帧颜色；disp：按画布实际的设备像素尺寸重新采样后的画面
  const S = { dev: null, R: null, src: null, disp: null, dw: 0, dh: 0, X: null, Y: null, tmp: null,
    from: null, target: null, t: 0, playing: false, started: false, lastStep: -1, photo: null };
  const cache = new Map();                          // 同一张图在同一机型上只抖动一次

  function setDevice(d) {
    S.dev = d;
    $('#device').style.setProperty('--case-aspect', d.caseAspect);
    $('#case').src = d.caseImage;
    const b = 0.004, w = d.window;                 // 屏幕四周多铺一点，藏在壳的边框下面
    Object.assign(canvas.style, { left: (w.x - b) * 100 + '%', top: (w.y - b * d.caseAspect) * 100 + '%',
      width: (w.w + 2 * b) * 100 + '%', height: (w.h + 2 * b * d.caseAspect) * 100 + '%' });
    S.R = ReinkEngine.buildRefresh(d.refresh, d.palette);
    S.src = new Uint32Array(d.panel.w * d.panel.h); S.dw = S.dh = 0;
    const white = ReinkEngine.PALETTES[d.palette].names.findIndex(c => c.en === 'white');
    S.from = new Uint8Array(d.panel.w * d.panel.h).fill(white); S.target = S.from.slice();
    S.t = S.R.duration; S.playing = false; S.started = false; S.lastStep = -1;
    buildBar(); renderDevices(); fitCanvas();
  }

  // ---------- 显示：面板像素按面积平均到屏幕上的实际设备像素 ----------
  // 屏幕在页面上只有一两百个 CSS 像素宽，却有 552 个面板像素。让浏览器直接缩放的话，它只抽取其中一部分点，
  // 抖动图案会变成随缩放比例变化的杂纹。这里每个显示像素取它覆盖到的所有面板像素的面积加权平均，
  // 相当于人眼在一定距离外把抖动点混在一起看；显示尺寸大于面板时就看到一颗颗真实的像素。
  // 按 sRGB 数值平均，和抖动时的误差计算一致。
  function spans(sn, dn) {                         // 每个目标像素覆盖的源像素：起点、个数、权重
    const k = sn / dn, src0 = new Int32Array(dn), cnt = new Int32Array(dn), off = new Int32Array(dn), w = [];
    for (let j = 0; j < dn; j++) {
      const a = j * k, b = (j + 1) * k, i0 = Math.min(sn - 1, Math.floor(a)), i1 = Math.min(sn, Math.max(i0 + 1, Math.ceil(b - 1e-9)));
      src0[j] = i0; cnt[j] = i1 - i0; off[j] = w.length;
      for (let i = i0; i < i1; i++) w.push((Math.min(b, i + 1) - Math.max(a, i)) / k);
    }
    return { src0, cnt, off, w: Float32Array.from(w) };
  }
  function fitCanvas() {
    if (!S.dev) return;
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const dw = Math.max(1, Math.round(r.width * dpr)), dh = Math.max(1, Math.round(r.height * dpr));
    if (dw === S.dw && dh === S.dh) return;
    S.dw = dw; S.dh = dh; canvas.width = dw; canvas.height = dh;
    S.X = spans(S.dev.panel.w, dw); S.Y = spans(S.dev.panel.h, dh);
    S.tmp = new Float32Array(S.dev.panel.h * dw * 3);
    S.disp = ctx.createImageData(dw, dh);
    if (S.R) { const step = Math.min(S.R.steps - 1, Math.floor(S.t / S.R.dt + 1e-6)); S.lastStep = step; draw(step); }
  }
  function resample() {
    const src = S.src, sw = S.dev.panel.w, sh = S.dev.panel.h, dw = S.dw, dh = S.dh, X = S.X, Y = S.Y, tmp = S.tmp;
    for (let y = 0; y < sh; y++) {                 // 先横向
      const row = y * sw;
      for (let j = 0; j < dw; j++) {
        let r = 0, g = 0, b = 0; const s0 = row + X.src0[j], n = X.cnt[j], o = X.off[j];
        for (let t = 0; t < n; t++) { const c = src[s0 + t], wt = X.w[o + t]; r += (c & 255) * wt; g += (c >> 8 & 255) * wt; b += (c >> 16 & 255) * wt; }
        const q = (y * dw + j) * 3; tmp[q] = r; tmp[q + 1] = g; tmp[q + 2] = b;
      }
    }
    const out = new Uint32Array(S.disp.data.buffer);
    for (let i = 0; i < dh; i++) {                 // 再纵向
      const s0 = Y.src0[i], n = Y.cnt[i], o = Y.off[i];
      for (let j = 0; j < dw; j++) {
        let r = 0, g = 0, b = 0;
        for (let t = 0; t < n; t++) { const q = ((s0 + t) * dw + j) * 3, wt = Y.w[o + t]; r += tmp[q] * wt; g += tmp[q + 1] * wt; b += tmp[q + 2] * wt; }
        out[i * dw + j] = (255 << 24) | ((b + 0.5) << 16) | ((g + 0.5) << 8) | (r + 0.5);
      }
    }
    ctx.putImageData(S.disp, 0, 0);
  }
  // 页面缩放（会改变 devicePixelRatio）、窗口大小变化、版式变化时，重新按实际像素尺寸采样
  new ResizeObserver(() => fitCanvas()).observe(canvas);
  window.addEventListener('resize', () => fitCanvas());

  const loadImage = src => new Promise((ok, fail) => { const im = new Image(); im.onload = () => ok(im); im.onerror = fail; im.src = src; });
  async function indicesFor(p) {
    const key = S.dev.id + '|' + p.src;
    if (cache.has(key)) return cache.get(key);
    const im = await loadImage(p.src), W = S.dev.panel.w, H = S.dev.panel.h;
    work.width = W; work.height = H;
    const s = Math.max(W / im.width, H / im.height), dw = im.width * s, dh = im.height * s;   // 居中裁剪铺满
    wctx.fillStyle = '#fff'; wctx.fillRect(0, 0, W, H); wctx.imageSmoothingQuality = 'high';
    wctx.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
    const idx = ReinkEngine.convert(wctx.getImageData(0, 0, W, H), S.dev.palette);
    cache.set(key, idx); return idx;
  }

  // 换图：从屏幕现在的画面（上一张的终态）刷到新图
  // 当前图片的名字和出处（手机上没有悬停提示，所以直接写在壳下面）
  function credit() {
    const el = $('#credit'), p = S.photo; el.textContent = '';
    if (!p) return;
    el.append(nm(p.title));
    if (p.credit) {
      el.append(tr(' · Photo: ', ' · 摄影 '));
      const a = document.createElement('a'); a.href = p.link; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = p.credit; el.append(a, tr(' on Unsplash', '（Unsplash）'));
    }
  }
  async function show(p) {
    S.photo = p; markThumbs(); credit();
    const idx = await indicesFor(p);
    if (S.photo !== p) return;                      // 等抖动时又点了别的
    S.from = S.target; S.target = idx;
    S.t = 0; S.playing = true; S.started = true; S.lastStep = -1;
  }
  $('#replay').addEventListener('click', () => { if (!S.started) return; S.t = 0; S.playing = true; S.lastStep = -1; });

  // ---------- 画面和进度 ----------
  function draw(step) {
    if (!S.disp) return;
    const n = S.R.n, base = step * n * n, L = S.R.lut, src = S.src, f = S.from, g = S.target;
    for (let i = 0; i < src.length; i++) src[i] = L[base + f[i] * n + g[i]];
    resample();
  }
  function buildBar() {
    const bar = $('#bar'), legend = $('#legend'), R = S.R;
    bar.querySelectorAll('i').forEach(n => n.remove()); legend.textContent = '';
    let prev = 0;
    R.phases.forEach(p => {
      const i = document.createElement('i'); i.style.width = ((p.end - prev) / R.duration * 100) + '%'; i.style.background = p.color;
      bar.insertBefore(i, $('#head')); prev = p.end;
      const s = document.createElement('span'); s.style.setProperty('--c', p.color); s.textContent = nm(p.name); legend.appendChild(s);
    });
  }
  function transport() {
    const R = S.R, ph = R.phases.find(p => S.t < p.end);
    const phase = nm(ph ? ph.name : R.phases[R.phases.length - 1].name);
    $('#phase').textContent = !S.started ? tr('Idle', '静止') : S.t >= R.duration ? tr('Done', '刷新完成')
      : (S.playing ? tr('Refreshing · ', '刷新中 · ') : tr('Paused · ', '已暂停 · ')) + phase;
    $('#clock').textContent = S.t.toFixed(1) + ' / ' + R.duration.toFixed(1) + tr(' s', ' 秒');
    $('#head').style.left = (S.t / R.duration * 100) + '%';
  }
  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (S.playing) { S.t += dt; if (S.t >= S.R.duration) { S.t = S.R.duration; S.playing = false; } }
    const step = Math.min(S.R.steps - 1, Math.floor(S.t / S.R.dt + 1e-6));
    if (step !== S.lastStep) { S.lastStep = step; draw(step); transport(); }
    requestAnimationFrame(tick);
  }

  // ---------- 缩略图、上传、机型切换 ----------
  const thumbs = $('#thumbs'), addBtn = $('#add');
  function addThumb(p) {
    const b = document.createElement('button'); b.type = 'button'; b._photo = p;
    const im = document.createElement('img'); im.src = p.src; im.alt = ''; im.loading = 'lazy'; b.appendChild(im);
    b.addEventListener('click', () => show(p));
    thumbs.insertBefore(b, addBtn); titleThumb(b); return b;
  }
  const titleThumb = b => { const t = thumbTitle(b._photo); b.title = t; b.setAttribute('aria-label', tr('Show: ', '换成：') + t); };
  const markThumbs = () => thumbs.querySelectorAll('button:not(.add)').forEach(b => b.setAttribute('aria-pressed', String(b._photo === S.photo)));
  addBtn.addEventListener('click', () => $('#file').click());
  $('#file').addEventListener('change', () => {
    const f = $('#file').files[0]; if (!f) return; $('#file').value = '';
    const p = { src: URL.createObjectURL(f), title: { en: 'Your image', zh: '你的图片' } };
    addThumb(p); show(p);
  });
  function renderDevices() {
    const box = $('#devices'), list = window.REINK_DEVICES;
    box.hidden = list.length < 2; box.textContent = '';
    if (list.length < 2) return;
    list.forEach(d => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = nm(d.label);
      b.setAttribute('aria-pressed', String(d === S.dev));
      b.addEventListener('click', () => { if (d === S.dev) return; setDevice(d); if (S.photo) show(S.photo); });
      box.appendChild(b);
    });
  }

  langHooks.push(() => {
    thumbs.querySelectorAll('button:not(.add)').forEach(titleThumb);
    if (S.R) { buildBar(); transport(); renderDevices(); credit(); }
  });

  // 调试、以及以后对照实拍视频调关键帧用：ReinkSim.seek(秒) 跳到这次刷新的某个时刻并停住
  window.ReinkSim = {
    seek(t) { S.t = Math.max(0, Math.min(S.R.duration, +t || 0)); S.playing = false; S.started = true; S.lastStep = -1;
      const step = Math.min(S.R.steps - 1, Math.floor(S.t / S.R.dt + 1e-6)); S.lastStep = step; draw(step); transport(); },
    get state() { return { t: S.t, playing: S.playing, photo: S.photo && S.photo.src, device: S.dev.id }; },
  };

  applyLanguage(LANG);
  setDevice(window.REINK_DEVICES[0]);
  PHOTOS.forEach(addThumb);
  requestAnimationFrame(tick);
  show(PHOTOS[0]);                                   // 打开页面就从白屏刷出第一张
})();
