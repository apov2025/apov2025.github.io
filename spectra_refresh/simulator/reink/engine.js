// Reink 四色电子纸的简化引擎（没有粒子物理）：
//   1. 原图压进面板能显示的亮度和色域（和 Spectra 模拟器同一套做法）；
//   2. Floyd–Steinberg 误差扩散抖动成面板的几种颜色；
//   3. 全屏闪刷：每个像素按“旧颜色 → 新颜色”走一条颜色时间线，预先算成查找表，播放时逐帧查表。
// 闪刷的节奏是估算的，没有这块屏的实拍视频。拿到视频后只需要改 REFRESH 里的关键帧。
(function () {
  'use strict';

  // 面板颜色：屏上的近似观感（未校准），沿用 Spectra 模拟器里的黑、白、黄、红
  const PALETTES = {
    bwry: {
      names: [{ en: 'black', zh: '黑' }, { en: 'white', zh: '白' }, { en: 'yellow', zh: '黄' }, { en: 'red', zh: '红' }],
      rgb: [[28, 26, 34], [214, 218, 212], [214, 190, 40], [160, 38, 34]],
    },
  };

  const mix = (a, b, f) => [0, 1, 2].map(c => a[c] + (b[c] - a[c]) * f);

  // 颜色时间线的写法：从旧颜色出发，to(时刻, 颜色, 过渡秒数) 表示“到这个时刻之前保持，之后在过渡时间内变过去”
  function track(c0) {
    const keys = [[0, c0]]; let cur = c0;
    return {
      keys,
      to(t, c, rise = 0.18) { keys.push([t, cur], [t + rise, c]); cur = c; return this; },
    };
  }

  // 刷新方案。phases 用于进度条和阶段名；keys(旧, 新, 调色板) 返回这个组合的关键帧
  const REFRESH = {
    bwryFlash: {
      duration: 18,
      phases: [
        { name: { en: 'Precondition', zh: '预处理' }, end: 2.4, color: '#8d8a84' },
        { name: { en: 'Clear', zh: '清屏' }, end: 6.4, color: '#3b3d4a' },
        { name: { en: 'Yellow', zh: '显黄' }, end: 9.4, color: '#d8be28' },
        { name: { en: 'Black', zh: '显黑' }, end: 12.4, color: '#1c1a22' },
        { name: { en: 'Red', zh: '显红' }, end: 18, color: '#b0352e' },
      ],
      keys(o, n, P) {
        const [K, W, Y, R] = P, old = P[o];
        const inv = [W, K, mix(K, Y, 0.35), mix(K, R, 0.4)][o];
        const tk = track(old);
        // 预处理：旧画面和它的反相交替闪三次（直流平衡）
        for (let k = 0; k < 3; k++) { tk.to(0.2 + k * 0.7, inv); tk.to(0.55 + k * 0.7, old); }
        // 清屏：全屏黑白交替四次，旧画面的残影逐渐消失
        for (let k = 0; k < 4; k++) { const g = 0.14 * (1 - k / 4); tk.to(2.4 + k, mix(K, old, g)); tk.to(2.9 + k, mix(W, old, g * 0.6)); }
        // 显黄：全屏先变黄，不该是黄的像素退回白色，再来一次
        tk.to(6.4, Y, 0.3);
        if (n === 2) { tk.to(8.2, mix(Y, W, 0.15)); tk.to(8.6, Y); }
        else { tk.to(7.4, W, 0.25); tk.to(8.0, mix(W, Y, 0.6), 0.2); tk.to(8.6, W, 0.25); }
        // 显黑：黑色像素闪两下后定住；黄色略暗一下；其余保持白
        if (n === 0) { tk.to(9.4, K, 0.2); tk.to(10.2, W, 0.15); tk.to(10.6, K, 0.2); tk.to(11.4, mix(K, W, 0.12), 0.12); tk.to(11.7, K, 0.15); }
        else if (n === 2) { tk.to(9.4, mix(Y, K, 0.3), 0.2); tk.to(10.2, Y, 0.2); }
        else { tk.to(9.4, mix(W, K, 0.12), 0.2); tk.to(10.2, W, 0.2); }
        // 显红：红粒子最慢，一个脉冲一个脉冲地推上来，每次略回落；白色像素被带出一点粉
        if (n === 3) [0.3, 0.24, 0.52, 0.46, 0.7, 0.64, 0.84, 0.8, 0.95, 0.92, 1].forEach((f, k) => tk.to(12.4 + k * 0.5, mix(W, R, f), 0.2));
        else if (n === 1) { tk.to(12.6, mix(W, R, 0.05), 0.3); tk.to(16.8, W, 0.4); }
        tk.to(17.6, P[n], 0.3);                       // 收尾：准确落到目标色
        return tk.keys;
      },
    },
  };

  // 原图 → 面板范围：亮度压进面板的黑白之间，饱和度补一点，超出色域的交给抖动
  const SAT = 1.2;
  function toPanel(P, r, g, b, out) {
    const Y = 0.3 * r + 0.59 * g + 0.11 * b, k = P[0], w = P[1];
    out[0] = k[0] + (w[0] - k[0]) * Math.max(0, Math.min(255, Y + (r - Y) * SAT)) / 255;
    out[1] = k[1] + (w[1] - k[1]) * Math.max(0, Math.min(255, Y + (g - Y) * SAT)) / 255;
    out[2] = k[2] + (w[2] - k[2]) * Math.max(0, Math.min(255, Y + (b - Y) * SAT)) / 255;
  }
  // 32×32×32 查找表：任意颜色 → 最接近的面板颜色。色偏的权重高于亮度差，灰色才会用黑白去混
  const cubes = {};
  function cubeFor(name) {
    if (cubes[name]) return cubes[name];
    const P = PALETTES[name].rgb, yc = P.map(p => { const L = 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]; return [L, p[0] - L, p[2] - L]; });
    const cube = new Uint8Array(32768);
    for (let r = 0; r < 32; r++) for (let g = 0; g < 32; g++) for (let b = 0; b < 32; b++) {
      const er = r * 8 + 4, eg = g * 8 + 4, eb = b * 8 + 4, L = 0.3 * er + 0.59 * eg + 0.11 * eb;
      let best = 0, bd = 1e12;
      for (let p = 0; p < P.length; p++) {
        const q = yc[p], dL = L - q[0], dCr = (er - L) - q[1], dCb = (eb - L) - q[2];
        const e = dL * dL + 4 * dCr * dCr + 2 * dCb * dCb;
        if (e < bd) { bd = e; best = p; }
      }
      cube[r << 10 | g << 5 | b] = best;
    }
    return (cubes[name] = cube);
  }
  // ImageData → 每像素的面板颜色下标
  function convert(img, paletteName) {
    const P = PALETTES[paletteName].rgb, cube = cubeFor(paletteName), W = img.width, H = img.height;
    const d = new Float32Array(W * H * 3), out = new Uint8Array(W * H), px = img.data, t = [0, 0, 0];
    for (let i = 0; i < W * H; i++) { toPanel(P, px[i * 4], px[i * 4 + 1], px[i * 4 + 2], t); d[i * 3] = t[0]; d[i * 3 + 1] = t[1]; d[i * 3 + 2] = t[2]; }
    const q5 = v => (v <= 0 ? 0 : v >= 255 ? 31 : v >> 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3, best = cube[q5(d[i]) << 10 | q5(d[i + 1]) << 5 | q5(d[i + 2])];
      out[y * W + x] = best;
      const rgb = P[best];
      for (let c = 0; c < 3; c++) {                  // 误差扩散，限幅防止拖尾
        const e = Math.max(-90, Math.min(90, d[i + c] - rgb[c]));
        if (x + 1 < W) d[i + 3 + c] += e * 7 / 16;
        if (y + 1 < H) { if (x > 0) d[i + (W - 1) * 3 + c] += e * 3 / 16; d[i + W * 3 + c] += e * 5 / 16; if (x + 1 < W) d[i + (W + 1) * 3 + c] += e / 16; }
      }
    }
    return out;
  }

  // 刷新查找表：lut[step * n² + 旧 * n + 新] = 那一帧的颜色（ABGR，直接写进 ImageData）
  const DT = 1 / 30;
  const ease = x => x * x * (3 - 2 * x);
  function buildRefresh(profileName, paletteName) {
    const prof = REFRESH[profileName], P = PALETTES[paletteName].rgb, n = P.length;
    const steps = Math.round(prof.duration / DT) + 1, lut = new Uint32Array(steps * n * n);
    for (let o = 0; o < n; o++) for (let t = 0; t < n; t++) {
      const keys = prof.keys(o, t, P);
      for (let k = 1; k < keys.length; k++) if (keys[k][0] < keys[k - 1][0]) throw new Error(`关键帧时间倒退：${profileName} ${o}→${t}`);
      let seg = 0;
      for (let s = 0; s < steps; s++) {
        const time = s * DT;
        while (seg < keys.length - 2 && keys[seg + 1][0] <= time) seg++;
        const [t0, c0] = keys[seg], [t1, c1] = keys[Math.min(seg + 1, keys.length - 1)];
        const f = t1 > t0 ? ease(Math.max(0, Math.min(1, (time - t0) / (t1 - t0)))) : 1;
        const c = mix(c0, c1, f).map(v => Math.max(0, Math.min(255, Math.round(v))));
        lut[s * n * n + o * n + t] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
      }
    }
    return { duration: prof.duration, phases: prof.phases, dt: DT, steps, n, lut };
  }

  window.ReinkEngine = { PALETTES, REFRESH, convert, buildRefresh };
})();
