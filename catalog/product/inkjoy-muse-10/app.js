'use strict';
// 三个设备页（Muse 10 寸、磁浮站机柜、海报立牌）共用的刷新模拟器：Spectra 6 的波形和粒子模型、图库、播放条、横截面和说明。
// 每个页面先写好 window.DEVICE（屏幕像素、拼接、有哪些显示方式和 3D 场景、自己的说明段落），再加载本文件，本文件据此生成整页。
const D = Object.assign({
  name: { en: 'Spectra 6', zh: 'Spectra 6' }, maker: { en: '', zh: '' },
  title: { en: 'Spectra 6 Refresh Simulator', zh: 'Spectra 6 刷新模拟器' },
  panel: { w: 1200, h: 1600 },   // 面板的实际像素（宽 × 高）
  sim: 1,                        // 模拟时一个格子代表 sim × sim 个面板像素；大屏用 2，播放才流畅
  tiles: 1,                      // 上下拼接的面板块数。每块有自己的控制器，Ripple 的延迟图各走各的
  seam: 0,                       // 两块面板之间的拼缝有多宽（面板像素）
  views: ['screen', 'both', 'patch'],
  scenes: [],                    // 3D 场景，名字见 scene3d.js
  look: {},                      // 2D 画框的样子：{ frame: 外框颜色, mat: 衬纸颜色, matK: 衬纸宽 / 屏宽, padK: 外框宽 / 屏宽 }
  about: [],                     // 这台设备自己的说明段落 [{ en, zh }]，放在“模型说明”中间
}, window.DEVICE);

// ---------- 整页的结构。英文写在标签里，中文放 data-zh，换语言时由 applyLanguage 替换 ----------
const VIEWS = { screen: { en: 'Simulated', zh: '模拟图' }, both: { en: 'Original + simulated', zh: '原图 + 模拟图' }, scene: { en: 'Real scene', zh: '真实场景' },
  patch: { en: 'Particle area', zh: '粒子区域' }, '3d': { en: '3D scene', zh: '3D 场景' } };
const SCENES = { royal: { en: 'Mall atrium', zh: '商场中庭' }, cafe: { en: 'Café', zh: '咖啡馆' }, maglev: { en: 'Pudong maglev', zh: '浦东磁浮站' } };
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const zhAttr = t => t.zh && t.zh !== t.en ? ` data-zh="${attr(t.zh)}"` : '';
const buttons = (table, keys) => keys.map(k => `<button data-v="${k}"${zhAttr(table[k])}>${table[k].en}</button>`).join('\n            ');
document.body.insertAdjacentHTML('afterbegin', `
<header class="site-header">
  <a class="site-title" href="/catalog/"><strong>Catalog</strong> <span>by apov</span></a>
  <div class="header-actions">
    ${D.product ? `<p class="buy"><span class="price">${D.product.price}</span><a class="buy-link" href="${attr(D.product.url)}" target="_blank" rel="noopener noreferrer"><span${zhAttr(D.product.label)}>${D.product.label.en}</span> <span aria-hidden="true">↗</span></a></p>` : ''}
    <div class="language-switch" role="group" aria-label="Language" data-zh-aria-label="语言">
      <button type="button" lang="zh-CN" data-language="zh-CN" aria-pressed="false">中文</button><span aria-hidden="true">/</span><button type="button" lang="en" data-language="en" aria-pressed="true">English</button>
    </div>
    <a class="close-button" href="/catalog/" aria-label="Back to catalog" data-zh-aria-label="返回目录">✕</a>
  </div>
</header>
<main>
  <section class="col library">
    <h1><strong${zhAttr(D.name)}>${D.name.en}</strong> <span${zhAttr(D.maker)}>${D.maker.en}</span></h1>
    <p class="sub" data-zh="刷新模拟器 · 点一张图开始换图">Refresh simulator · pick an image</p>
    <h2 data-zh="真实照片">Photos</h2>
    <div class="thumbs" id="g-photo"></div>
    <h2 data-zh="风格化（版画、绘画）">Prints &amp; paintings</h2>
    <div class="thumbs" id="g-art"></div>
    <h2 data-zh="广告牌素材">Signage</h2>
    <div class="thumbs" id="g-ad"></div>
    <h2 data-zh="难点图（Spectra 不擅长）">Hard cases (Spectra's weak spots)</h2>
    <div class="thumbs" id="g-hard"></div>
    <h2 data-zh="测试图">Test patterns</h2>
    <div class="thumbs" id="g-test"></div>
    <h2 data-zh="我的图片">My images</h2>
    <div class="thumbs" id="g-mine">
      <button class="add" id="add" title="Upload an image" aria-label="Upload an image" data-zh-title="上传图片" data-zh-aria-label="上传图片">+</button>
    </div>
    <input type="file" id="file" accept="image/*" hidden>
  </section>

  <section class="col center">
    <div class="stage" id="stage"><div class="pair">
      <figure class="unit" id="origUnit">
        <figcaption data-zh="原图">Original</figcaption>
        <div class="frame"><div class="mat"><canvas id="orig" width="600" height="800"></canvas></div></div>
      </figure>
      <figure class="unit" id="sceneUnit">
        <canvas id="scene" width="1500" height="2000" aria-label="The simulated screen placed in a real photo" data-zh-aria-label="模拟屏放进真实场景的效果"></canvas>
      </figure>
      <figure class="unit pu">
        <figcaption data-zh="整屏模型（同一块区域放大）">Full-screen model (same area, enlarged)</figcaption>
        <canvas id="patchRef" width="480" height="480"></canvas>
      </figure>
      <figure class="unit pu">
        <figcaption id="patchInfo">Particle simulation</figcaption>
        <canvas id="patchSim" width="480" height="480"></canvas>
      </figure>
      <canvas id="three" aria-label="3D scene: drag to turn the screen, Shift + drag to turn around, scroll to zoom" title="Drag: turn the screen · Shift + drag: face another way · Scroll: zoom"
        data-zh-aria-label="3D 场景：拖拽转动屏幕，Shift 加拖拽转身，滚轮变焦" data-zh-title="拖拽：转动屏幕 · Shift + 拖拽：转身换方向 · 滚轮：变焦"></canvas>
      <figure class="unit" id="simUnit">
        <figcaption data-zh="模拟图">Simulated</figcaption>
        <div class="frame"><div class="mat">
          <canvas id="screen" width="600" height="800"></canvas>
          <div id="mark"></div>
        </div></div>
      </figure>
    </div></div>
    <div class="transport">
      <div class="line" style="justify-content: space-between">
        <span class="phase" id="phase">Idle</span>
        <span class="clock" id="clock"></span>
      </div>
      <div class="bar" id="bar"><span class="head" id="head"></span></div>
      <input type="range" id="scrub" min="0" max="1" step="0.0005" value="1" aria-label="Refresh progress" data-zh-aria-label="刷新进度">
      <div class="line" style="margin-top: 4px">
        <span class="lbl" data-zh="刷新方式">Refresh</span>
        <div class="seg" id="mode" role="radiogroup" aria-label="Refresh mode" data-zh-aria-label="刷新方式">
          <button data-v="flash" data-zh="全屏闪刷">Full flash</button>
          <button data-v="cloud" data-zh="Ripple 云雾">Ripple cloud</button>
          <button data-v="clock" data-zh="Ripple 时钟">Ripple clock</button>
          <button data-v="fastc" data-zh="彩色快刷">Fast color</button>
          <button data-v="by" data-zh="黑黄快刷">Fast black-yellow</button>
        </div>
      </div>
      <div class="line" style="margin-top: 6px; justify-content: space-between">
        <div class="line">
          <span class="lbl" data-zh="显示">View</span>
          <div class="seg" id="view" role="radiogroup" aria-label="View" data-zh-aria-label="显示">
            ${buttons(VIEWS, D.views)}
          </div>
          <div class="seg" id="light" role="radiogroup" aria-label="3D scene setting" data-zh-aria-label="3D 场景的环境" hidden>
            ${buttons(SCENES, D.scenes)}
          </div>
          <button class="btn" id="play">Pause</button>
          <button class="btn" id="replay" data-zh="重播">Replay</button>
          <div class="line">                    <!-- "速度"和它的按钮一起换行 -->
            <span class="lbl" data-zh="速度">Speed</span>
            <div class="seg" id="speed" role="radiogroup" aria-label="Playback speed" data-zh-aria-label="播放速度">
              <button data-v="0.1">0.1×</button>
              <button data-v="0.25">0.25×</button>
              <button data-v="0.5">0.5×</button>
              <button data-v="1">1×</button>
              <button data-v="3">3×</button>
            </div>
          </div>
        </div>
        <div class="legend" id="legend"></div>
      </div>
    </div>
  </section>

  <section class="col inspector">
    <h2 data-zh="逐粒子模拟（3 个相邻像素）">Particle simulation (3 adjacent pixels)</h2>
    <p class="info" id="selinfo"></p>
    <canvas id="xsec" width="1200" height="540" aria-label="Particle simulation of the selected pixel and its left and right neighbors" data-zh-aria-label="所选像素和左右两个相邻像素的粒子模拟"></canvas>
    <p class="cap"><span data-zh="三个相邻像素的横截面，中间是选中的那个。上方色条是由粒子分布算出的颜色，细条是整屏模型的颜色；底部是像素电极 ">Cross-section of three adjacent pixels, the selected one in the middle. The top bar is the color computed from the particle layout, the thin bar is the full-screen model's color; at the bottom is the pixel electrode </span><b id="xv">0 V</b><span data-zh="（红正、蓝负）。"> (red positive, blue negative).</span></p>
    <div class="dots">
      <span style="--c:#f2f2ee" data-zh="白粒子">White particles</span><span style="--c:#e3c62c" data-zh="黄粒子">Yellow particles</span>
      <span style="--c:#c2302a" data-zh="红粒子">Red particles</span><span style="--c:#2f52b8" data-zh="蓝粒子">Blue particles</span>
    </div>
    <canvas id="wave" width="1200" height="330" aria-label="Drive voltage and optical response of the selected pixel" data-zh-aria-label="所选像素的驱动电压和光学响应曲线"></canvas>

    <h2 data-zh="条件">Conditions</h2>
    <div class="settings">
      <span class="lbl" data-zh="基色数量">Primaries</span>
      <div class="val"><div class="seg" id="ncol" role="radiogroup" aria-label="Number of primaries" data-zh-aria-label="基色数量">
        <button data-v="6">6</button>
        <button data-v="9">9</button>
        <button data-v="48">48</button>
        <button data-v="128">128</button>
      </div></div>
      <label for="temp" data-zh="环境温度">Temperature</label>
      <div class="val"><input type="range" id="temp" min="-5" max="45" step="1" value="25">
        <span id="tempv" class="clock" style="width:40px; text-align:right; flex:none">25 °C</span></div>
      <label for="comp" data-zh="温度补偿">Temp. compensation</label>
      <div class="val"><input type="checkbox" id="comp" checked><span class="clock" id="compv"></span></div>
    </div>

    <details class="about">
      <summary data-zh="模型说明">About the model</summary>
      <p data-zh="在屏幕上点击或拖动选一个像素。右上的小图对它和左右两个邻居做逐粒子模拟：每颗粒子单独受电场力（含相邻像素的边缘电场和空间电荷屏蔽）、屈服阈值、重力和布朗运动，在黏稠液体里按过阻尼运动，并在电极上堆积；像素颜色由粒子的实际分布算出。整屏画面仍用简化模型（每种粒子一个整体高度），两者的颜色并排显示，可以对比。没有模拟的：液体本身的流动、粒子之间一对一的静电力和抱团、微杯的三维形状。">Click or drag on the screen to pick a pixel. The small view at top right simulates it and its two neighbors particle by particle: each particle feels the electric field (including fringe fields from neighboring pixels and space-charge screening), a yield threshold, gravity and Brownian motion, moves overdamped through viscous fluid, and piles up on the electrodes; the pixel's color is computed from where the particles actually are. The full screen still uses a simplified model (one overall height per particle type), and the two colors are shown side by side for comparison. Not simulated: flow of the fluid itself, particle-to-particle electrostatic forces and clumping, and the 3D shape of the microcups.</p>
      <p data-zh="这是反推出来的模型，不是官方数据：四种粒子有公开资料，各阶段的时长和脉冲周期来自慢动作视频；粒子的电荷、速度、启动阈值和每种颜色的写入电压是为了重现视频里的现象而假设的。">This model is reverse-engineered, not official data. The four particle types are publicly documented, and the phase durations and pulse periods come from slow-motion video; particle charge, speed, threshold and the drive voltage for each color are assumptions chosen to reproduce what the video shows.</p>
      <p data-zh="Ripple 方式下每个像素走的是同一套波形，只是起始时间按一张延迟图错开：云雾约 2.6 秒、带颗粒；时钟扫描从 6 点方向逆时针转一圈约 5.4 秒。两者都按视频实测设置。">In the Ripple modes every pixel runs the same waveform; only its start time is offset by a delay map. Cloud spreads over about 2.6 s with a grainy texture; Clock sweeps counter-clockwise from 6 o'clock, one turn in about 5.4 s. Both are set from video measurements.</p>
      <p data-zh="屏幕显示的和原图不会一样：屏幕只有六种原色，白是浅灰、黑是深灰。换图前先把原图的亮度范围压进屏幕的黑白之间，再用误差扩散抖动成六色，中间色全靠相邻像素混出来。点“原图 + 模拟图”可以并排对比。六种原色的色值是估的，没有校准。">The screen won't match the original: it has only six primaries, its white is light gray and its black dark gray. Before each change the image's brightness range is squeezed between the screen's black and white, then error-diffusion dithered to six colors, so every in-between color is mixed from neighboring pixels. Use “Original + simulated” to compare side by side. The six primary colors are estimates, not calibrated.</p>
      <p data-zh="基色数量：标准是 6 种。更多的基色按“像素里一部分粒子停在一种状态、其余停在另一种状态”来近似，都是六色之间的中间色，色域不变，但抖动颗粒更细。9 色加的是橙、青、浅绿；48 和 128 是在六色两两之间均匀分档（128 档实际是 126 色）。具体取哪些颜色是我的推测。真实面板上每个像素只有一个电极，中间态靠专门的波形让粒子停在半途；这里的横截面把它画成两群粒子各走各的轨迹，电压只显示占比大的那一条。">Primaries: the standard is 6. More primaries are approximated as “some of the pixel's particles stop in one state, the rest in another”, so they are all in-between colors of the six: the gamut stays the same but the dither gets finer. 9 adds orange, cyan and light green; 48 and 128 split each pair of the six into even steps (128 is actually 126 colors). Which colors are used is a guess. A real panel has one electrode per pixel and reaches in-between states with dedicated waveforms that stop particles partway; here the cross-section draws two groups of particles on separate paths, and the voltage shows only the larger group.</p>
      ${D.about.map(p => `<p${zhAttr(p)}>${p.en}</p>`).join('\n      ')}
      <p data-zh="难点图挑的是六色屏最吃亏的内容：青、品红、紫这些离六个原色都远的颜色，柔和的渐变和肤色，低对比的粉彩，以及大片暗部。">The hard cases are what a six-color screen handles worst: colors far from all six primaries such as cyan, magenta and purple; soft gradients and skin tones; low-contrast pastels; and large dark areas.</p>
      <p data-zh="“粒子区域”把选中像素周围 48×48 个像素全部用粒子来算（每个像素 48 颗，分成 2×2 个小格），和整屏模型的同一块区域并排显示。右边每个像素画成 2×2 小格，能看到像素边缘被邻居带偏的样子。先在“模拟图”里点选位置，再切到“粒子区域”。">“Particle area” computes all 48×48 pixels around the selected pixel with particles (48 per pixel, in 2×2 sub-cells) and shows them next to the same area of the full-screen model. On the right each pixel is drawn as 2×2 sub-cells, so you can see pixel edges pulled off by their neighbors. Pick a spot in “Simulated” first, then switch to “Particle area”.</p>
      <p data-zh="快刷是按这个模型推出来的做法：彩色快刷用 1.2 秒把像素带到黄色状态，再用不到 1 秒写出目标色，最慢的红粒子来不及到位，所以红色偏橙、白色在原来深色的地方带残影；黑黄快刷只翻转最快的蓝、黄两种粒子，一次约 0.35 秒，不变的像素不驱动，第一次从彩色画面进入时要先花约 2 秒把慢粒子清到后面。每个像素会记住上次刷新后的粒子状态，下一次从那里出发。">The fast modes are derived from this model. Fast color spends 1.2 s bringing pixels to the yellow state, then writes the target color in under 1 s; the slowest red particles can't get there in time, so red leans orange and white keeps a ghost where it used to be dark. Fast black-yellow flips only the fastest blue and yellow particles, about 0.35 s each time, and leaves unchanged pixels alone; the first time it's entered from a color image it spends about 2 s clearing the slow particles to the back. Each pixel remembers its particle state from the last refresh and starts from there.</p>
      <p data-zh="温度越低，墨水越黏，粒子越慢。开着补偿时控制器把整套波形按比例拉长；关掉后低温下粒子走不到位，颜色会出错。">The colder it is, the thicker the ink and the slower the particles. With compensation on, the controller stretches the whole waveform proportionally; with it off, particles don't reach their places at low temperatures and colors come out wrong.</p>
      <p data-zh="照片来自 Unsplash，版画和油画是 Wikimedia Commons 上的公有领域作品，出处见缩略图悬停提示。">Photos are from Unsplash; the prints and paintings are public-domain works on Wikimedia Commons. Hover a thumbnail for its source.</p>
    </details>
  </section>
</main>
`);
{                                                // 屏幕比例和画框的样子写进 CSS 变量（见 app.css 开头）
  const L = D.look, aspect = D.panel.w / D.panel.h, matK = L.matK ?? .088, padK = L.padK ?? 0, r = document.documentElement.style;
  r.setProperty('--aspect', aspect); r.setProperty('--matk', matK); r.setProperty('--padk', padK);
  r.setProperty('--hk', (1 / aspect + 2 * (matK + padK) + .011).toFixed(4));
  r.setProperty('--wk', (.99 / (1 + 2 * (matK + padK))).toFixed(4));
  if (L.frame) r.setProperty('--frame', L.frame);
  if (L.mat) r.setProperty('--mat', L.mat);
  document.body.dataset.device = D.id || '';
}
// ---------- 语言：页面里写英文，中文放在 data-zh / data-zh-title / data-zh-aria-label；JS 里拼的文字用 tr(英, 中) ----------
// 语言选择和 apov 目录共用 localStorage 的 catalog-language（'en' 或 'zh-CN'），默认英文
let LANG = 'en';
try { if (localStorage.getItem('catalog-language') === 'zh-CN') LANG = 'zh-CN'; } catch (e) { /* 存储不可用时只在本次有效 */ }
const tr = (en, zh) => LANG === 'zh-CN' ? zh : en;
const nm = s => s && typeof s === 'object' ? tr(s.en, s.zh) : s;    // {en, zh} 或普通字符串
window.tr = tr;                                                        // scene3d.js 也用它
const langHooks = [];                                                  // 换语言后要重画的东西
function applyLanguage(lang, persist) {
  LANG = lang === 'zh-CN' ? 'zh-CN' : 'en';
  if (persist) try { localStorage.setItem('catalog-language', LANG); } catch (e) { /* 同上 */ }
  document.documentElement.lang = LANG;
  document.title = (D.pageTitle ? nm(D.pageTitle) : nm(D.title)) + ' — Catalog by apov';
  document.querySelectorAll('[data-zh]').forEach(e => { if (e.dataset.en === undefined) e.dataset.en = e.innerHTML; e.innerHTML = tr(e.dataset.en, e.dataset.zh); });
  for (const a of ['title', 'aria-label']) document.querySelectorAll(`[data-zh-${a}]`).forEach(e => {
    if (!e.hasAttribute('data-en-' + a)) e.setAttribute('data-en-' + a, e.getAttribute(a) || '');
    e.setAttribute(a, tr(e.getAttribute('data-en-' + a), e.getAttribute('data-zh-' + a)));
  });
  document.querySelectorAll('[data-language]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.language === LANG)));
  langHooks.forEach(f => f());
}
document.querySelectorAll('[data-language]').forEach(b => b.addEventListener('click', () => applyLanguage(b.dataset.language, true)));
applyLanguage(LANG);
const SIM = D.sim || 1;
const W = D.panel.w / SIM, H = D.panel.h / SIM;   // 模拟的格子数：面板像素数 ÷ sim（Muse 10 寸是 1200×1600，200 ppi）
const TILES = D.tiles || 1, TH = H / TILES;       // 上下拼接的面板块，每块 TH 行
const LW = 600, LH = Math.round(LW * H / W);      // 内置素材按 600 宽的逻辑坐标绘制（3:4 屏是 600×800），再放大到面板分辨率

// 六种原色在屏上的近似观感（未校准）：黑 白 黄 红 蓝 绿
const PAL = [[28,26,34],[214,218,212],[214,190,40],[160,38,34],[36,62,150],[44,110,70]];

// ---------- 波形模型 ----------
// 时间轴（秒，基准总长 20 s），来自 10× 慢动作视频的单像素测量
const T_PRE1 = 2.2, T_PRE2 = 3.2, T_PRE = 4.2;
const PULSE = 0.28, N_YEL = 12, N_BLK = 13;
const T_YEL = T_PRE + N_YEL * PULSE;      // 7.56
const T_BLK = T_YEL + N_BLK * PULSE;      // 11.2
const T_SHOW = 14.2;
const TUNE = 0.6, N_TUNE = 9;
const T_TUNE = T_SHOW + N_TUNE * TUNE;    // 19.6
let T_END = 20.0;                 // 当前波形方案的长度（秒）
const FULL_PHASES = [
  { name: { en: 'Precondition', zh: '预处理' },  end: T_PRE,  color: '#8d8a84' },
  { name: { en: 'Yellow reset', zh: '黄色复位' }, end: T_YEL,  color: '#d8be28' },
  { name: { en: 'Black reset', zh: '黑色复位' },  end: T_BLK,  color: '#23263a' },
  { name: { en: 'Develop', zh: '显色' },          end: T_SHOW, color: '#a8584f' },
  { name: { en: 'Fine-tune', zh: '微调' },        end: 20,  color: '#4f8a66' },
];
let PHASES = FULL_PHASES;

// ---------- 机理模型（反推，非官方数据） ----------
// 四种粒子：[白, 黄, 红, 蓝]。电压为正时把带正电的粒子推向观看面。
const Q   = [-1, -1, +1, +1];          // 电荷符号
const SPD = [0.7, 3.5, 0.45, 15.5];      // 25 °C、15 V 下每秒能穿越微杯几次
const VTH = [2, 5, 2, 9];              // 低于这个电压粒子不动（双稳态的来源）
const LAYER = 0.18, EDGE = 0.06;       // 贴在电极上时每层粒子的厚度；颜色过渡的软边
const env = { temp: 25, comp: true, stretch: 1 };
const speedFactor = T => Math.pow(2, (T - 25) / 12);   // 估计：每降 12 °C 粒子速度减半

// 驱动电压。阶段时长和脉冲周期来自视频实测，电压值是推测的。
const V1 = [-12, 12, 12, 0, 7, 8];     // 预处理第一步：预先抵消后面写入的净电荷（直流平衡）
function volt(n, t) {
  if (t < T_PRE1) return V1[n];
  if (t < T_PRE2) return -10;
  if (t < T_PRE)  return 10;
  // 复位阶段：反向短脉冲放在每个周期开头（第一个周期除外），这样阶段结束时粒子已经回到位
  if (t < T_YEL)  { const u = t - T_PRE; return u > PULSE && u % PULSE < 0.045 ? 15 : -15; }   // 黄色复位
  if (t < T_BLK)  { const u = t - T_YEL; return u > PULSE && u % PULSE < 0.025 ? -15 : 15; }   // 黑色复位
  if (t < T_SHOW) {                    // 显色：从黑色状态写出目标色
    const u = t - T_BLK;
    switch (n) {
      case 0: return u < .3 ? 15 : 0;
      case 1: return u < 1.5 ? -15 : u < 2.1 ? 7 : 0;     // 先到黄，再让黄粒子退到白粒子后面（7 V：离蓝粒子的 9 V 阈值留出余量）
      case 2: return u < 2.4 ? -15 : 0;
      case 3: return u < 1.5 ? -15 : u < 2.9 ? 7 : 0;     // 黄粒子退到底，之后低压只推红粒子
      case 4: return -4.2;                                // 低压：只有白、红粒子动（低于黄粒子的 5 V 阈值并留余量），蓝留在上面
      default: return -7;                                 // 黄粒子升到白粒子前面，蓝留在上面
    }
  }
  if (t < T_TUNE) {
    const ph = (t - T_SHOW) % TUNE;
    return [ph < .1 ? 15 : 0, ph < .3 ? -4 : 0, ph < .15 ? -15 : 0, ph < .45 ? 4.2 : 0, ph < .4 ? -4.2 : 0, ph < .15 ? -7 : 0][n];
  }
  return 0;
}

// 粒子运动：速度正比于超过阈值的电压；同一侧先到的粒子占住前排
function stepZ(z, ord, V, k) {
  const sV = Math.sign(V), aV = Math.abs(V);
  for (let q = 0; q < 4; q++) z[q] += Q[q] * sV * SPD[q] * Math.max(0, aV - VTH[q]) / (15 - VTH[q]) * k * DT;
  for (let i = 1; i < 4; i++) {        // 按高度排序（稳定，保留先到者的位置）
    const v = ord[i]; let j = i - 1;
    while (j >= 0 && z[ord[j]] < z[v]) { ord[j + 1] = ord[j]; j--; }
    ord[j + 1] = v;
  }
  for (let i = 0; i < 4; i++) z[ord[i]] = Math.min(z[ord[i]], 1 - i * LAYER);
  for (let i = 3; i >= 0; i--) z[ord[i]] = Math.max(z[ord[i]], (3 - i) * LAYER);
}

// 光学：白粒子反光，浮在它上方的彩色粒子做减色滤光；在八种叠放组合之间插值（线性光）
const toLin = v => Math.pow(v / 255, 2.2), toSrgb = v => Math.round(255 * Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2));
const lin = c => c.map(toLin);
const DARK = lin([24, 22, 26]), ORANGE = lin([190, 82, 30]);
const CORN = [[[lin(PAL[1]), lin(PAL[4])], [lin(PAL[3]), lin(PAL[0])]],      // [黄][红][蓝]
              [[lin(PAL[2]), lin(PAL[5])], [ORANGE, DARK]]];
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
function colorLin(z, out) {
  const y = smooth((z[1] - z[0]) / (2 * EDGE) + .5), r = smooth((z[2] - z[0]) / (2 * EDGE) + .5), b = smooth((z[3] - z[0]) / (2 * EDGE) + .5);
  for (let c = 0; c < 3; c++) {
    const c00 = CORN[0][0][0][c] * (1 - b) + CORN[0][0][1][c] * b, c01 = CORN[0][1][0][c] * (1 - b) + CORN[0][1][1][c] * b;
    const c10 = CORN[1][0][0][c] * (1 - b) + CORN[1][0][1][c] * b, c11 = CORN[1][1][0][c] * (1 - b) + CORN[1][1][1][c] * b;
    out[c] = (c00 * (1 - r) + c01 * r) * (1 - y) + (c10 * (1 - r) + c11 * r) * y;
  }
  return out;
}

// ---------- 快刷波形（推测） ----------
// 彩色快刷，约 2 秒：0.6 s 正压 + 0.6 s 负压把像素带到黄色状态，再用不到 1 s 写出目标色。
// 最慢的红粒子来不及完全到位：红色偏橙，白色在原来深色的地方会带残影。
function voltFast(s, n, t) {
  if (t < .6) return 15;
  if (t < 1.2) return -15;
  const u = t - 1.2;
  switch (n) {
    case 0: return u < .8 ? 15 : 0;                        // 黑：蓝粒子先到，红粒子随后
    case 1: return u < .6 ? 7 : 0;                         // 白：让黄粒子退到白粒子后面
    case 2: return 0;
    case 3: return u < .65 ? 15 : u < .85 ? -12 : 0;       // 红：红粒子升到白粒子上方后，用短脉冲把蓝粒子甩下去
    case 4: return u < .16 ? 15 : 0;                       // 蓝：一个短正脉冲，只有最快的蓝粒子来得及到前排
    default: return u < .12 ? 15 : u < .8 ? -7.5 : 0;      // 绿：蓝粒子到位后，把黄粒子送回白粒子上方
  }
}
// 黑黄快刷：只翻转最快的两种粒子（蓝、黄），不变的像素不驱动
function voltBY(s, n, t) {
  if (BASE[s] === n) return 0;
  return n === 4 ? (t < .16 ? 15 : 0) : (t < .35 ? -15 : 0);
}
// 从彩色画面第一次进入黑黄快刷：先花约 2 秒把慢粒子（白、红）清到后面
function voltBYEnter(s, n, t) {
  if (s === 2 || s === 12) return voltBY(s, n, t);
  if (t < .45) return 15;
  if (t < 1.95) return -15;
  return n === 4 && t < 2.11 ? 15 : 0;
}

// 像素状态：0–5 全刷后的六色，6–11 彩色快刷后的六色，12 黑黄快刷的蓝
const NS = 13, NC = NS * 6, BASE = [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 4];
const stateName = s => nm(NAME6[BASE[s]]) + (s >= 12 ? tr(' (fast black-yellow)', '（黑黄快刷）') : s >= 6 ? tr(' (fast color)', '（彩色快刷）') : '');
const PROFILES = {
  full:  { dur: 20,  phases: FULL_PHASES, volt: (s, n, t) => volt(n, t), next: (s, n) => n },
  fastc: { dur: 2.1, phases: [{ name: { en: 'Short reset', zh: '短复位' }, end: 1.2, color: '#d8be28' }, { name: { en: 'Write', zh: '写入' }, end: 2.1, color: '#4f8a66' }],
           volt: voltFast, next: (s, n) => 6 + n },
  by:    { dur: 0.4, phases: [{ name: { en: 'Flip', zh: '翻转' }, end: .4, color: '#d8be28' }],
           volt: voltBY, next: (s, n) => n === 4 ? 12 : 2 },
  byEnter: { dur: 2.2, phases: [{ name: { en: 'Clear slow particles', zh: '清理慢粒子' }, end: 1.95, color: '#8d8a84' }, { name: { en: 'Flip', zh: '翻转' }, end: 2.2, color: '#d8be28' }],
           volt: voltBYEnter, next: (s, n) => n === 4 ? 12 : 2 },
};
let prof = PROFILES.full;

// 查找表：lut[step*NC + 旧状态*6 + 新颜色]，step 是波形时间上的第几个 10 ms
const DT = 0.01, MAXSTEPS = 2001;
let STEPS = MAXSTEPS;
const LUT = new Uint32Array(MAXSTEPS * NC);
const HT = new Float32Array(MAXSTEPS * NC * 4);   // 粒子高度
const VT = new Float32Array(MAXSTEPS * NC);       // 驱动电压
const SZ = [[.18,0,.82,1], [1,.63,.2,0], [.82,1,.18,0], [.36,.18,.8,0], [.82,0,.25,1], [.64,.82,.2,1]];  // 各状态的静止粒子排布（下面用仿真结果替换）
const SCOL = [];                                  // 各状态静止时的颜色

function run(p, s0, n, k, store) {
  const z = SZ[s0].slice(), ord = [0, 1, 2, 3].sort((a, b) => z[b] - z[a]), c = [0, 0, 0];
  const steps = Math.round(p.dur / DT) + 1;
  for (let s = 0; s < steps; s++) {
    const V = p.volt(s0, n, s * DT);
    stepZ(z, ord, V, k);
    if (store) {
      const at = s * NC + s0 * 6 + n;
      colorLin(z, c);
      LUT[at] = (255 << 24) | (toSrgb(c[2]) << 16) | (toSrgb(c[1]) << 8) | toSrgb(c[0]);
      HT.set(z, at * 4); VT[at] = V;
    }
  }
  return z;
}
(function calibrate() {                           // 用常温仿真的终态作为各状态的静止排布
  for (let pass = 0; pass < 2; pass++) [0, 1, 2, 3, 4, 5].map(n => run(PROFILES.full, 0, n, 1, false)).forEach((z, n) => { SZ[n] = z; });
  for (let n = 0; n < 6; n++) SZ[6 + n] = SZ[n].slice();
  for (let pass = 0; pass < 3; pass++) for (let n = 0; n < 6; n++) SZ[6 + n] = run(PROFILES.fastc, 6 + n, n, 1, false);
  SZ[12] = SZ[4].slice(); SZ[12] = run(PROFILES.by, 2, 4, 1, false);
  for (let s = 0; s < NS; s++) SCOL[s] = colorLin(SZ[s], [0, 0, 0]).map(toSrgb);
})();
function build() {
  const sf = speedFactor(env.temp);
  env.stretch = env.comp ? 1 / sf : 1;            // 补偿：把波形拉长到粒子刚好走完
  T_END = prof.dur; STEPS = Math.round(T_END / DT) + 1; PHASES = prof.phases;
  for (let s = 0; s < NS; s++) for (let n = 0; n < 6; n++) run(prof, s, n, sf * env.stretch, true);
}
build();

// ---------- 图像：抖动到六色 ----------
function ditherBY(img, exact) {          // 黑黄快刷用：按亮度抖动成蓝（暗）/ 黄（亮）两色
  const W = img.width, H = img.height;
  const d = new Float32Array(W * H), out = new Uint8Array(W * H), px = img.data;
  for (let i = 0; i < d.length; i++) d[i] = (px[i*4] * .3 + px[i*4+1] * .59 + px[i*4+2] * .11 - 30) * 1.25;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, on = d[i] > 127, e = d[i] - (on ? 255 : 0);
    out[i] = on ? 2 : 4;
    if (exact) continue;
    if (x + 1 < W) d[i + 1] += e * 7/16;
    if (y + 1 < H) { if (x > 0) d[i + W - 1] += e * 3/16; d[i + W] += e * 5/16; if (x + 1 < W) d[i + W + 1] += e * 1/16; }
  }
  return out;
}
// 原图 → 屏幕能显示的范围：屏幕的白是浅灰、黑是深灰，对比度和饱和度都比原图低。
// 先把原图的亮度范围压进屏幕的黑白之间，饱和度稍微补一点，超出色域的部分交给抖动去逼近。
// 这里按 sRGB 数值计算：页面把屏幕缩小显示时浏览器也是按 sRGB 数值混色的，这样缩小后的观感才对。
const SAT = 1.2;
function toPanel(r, g, b, out) {
  const Y = .3 * r + .59 * g + .11 * b;
  out[0] = PAL[0][0] + (PAL[1][0] - PAL[0][0]) * Math.max(0, Math.min(255, Y + (r - Y) * SAT)) / 255;
  out[1] = PAL[0][1] + (PAL[1][1] - PAL[0][1]) * Math.max(0, Math.min(255, Y + (g - Y) * SAT)) / 255;
  out[2] = PAL[0][2] + (PAL[1][2] - PAL[0][2]) * Math.max(0, Math.min(255, Y + (b - Y) * SAT)) / 255;
}
const PALYC = PAL.map(p => { const L = .3 * p[0] + .59 * p[1] + .11 * p[2]; return [L, p[0] - L, p[2] - L]; });   // 亮度、红色差、蓝色差
// 基色表。六种基本状态之外的基色，按“像素里一部分粒子停在状态 a、其余停在状态 b”来近似：
// 颜色是两种状态按比例 f（b 的占比）混合。这些中间色都落在原来六色围成的范围内，色域不变。
const NAME6 = [{ en: 'black', zh: '黑' }, { en: 'white', zh: '白' }, { en: 'yellow', zh: '黄' }, { en: 'red', zh: '红' }, { en: 'blue', zh: '蓝' }, { en: 'green', zh: '绿' }];
const mixName = (a, b, f) => { const pa = Math.round((1 - f) * 100), pb = Math.round(f * 100);
  return { en: `${NAME6[a].en} ${pa}% + ${NAME6[b].en} ${pb}%`, zh: `${NAME6[a].zh} ${pa}% + ${NAME6[b].zh} ${pb}%` }; };
function makePalette(count) {
  const list = PAL.map((_, k) => ({ a: k, b: k, f: 0, name: NAME6[k] }));
  if (count === 9) list.push({ a: 2, b: 3, f: .5, name: { en: 'orange (yellow + red)', zh: '橙（黄 + 红）' } }, { a: 4, b: 1, f: .5, name: { en: 'cyan (blue + white, approx.)', zh: '青（蓝 + 白，近似）' } }, { a: 5, b: 2, f: .5, name: { en: 'light green (green + yellow)', zh: '浅绿（绿 + 黄）' } });
  else if (count > 9) {
    const levels = count === 48 ? [.25, .5, .75] : [1, 2, 3, 4, 5, 6, 7, 8].map(k => k / 9);
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
      if (count === 48 && a === 3 && b === 5) continue;      // 48 色档去掉红 + 绿这一对
      for (const f of levels) list.push({ a, b, f, name: mixName(a, b, f) });
    }
  }
  list.forEach(e => {
    e.rgb = [0, 1, 2].map(c => PAL[e.a][c] + (PAL[e.b][c] - PAL[e.a][c]) * e.f);
    const L = .3 * e.rgb[0] + .59 * e.rgb[1] + .11 * e.rgb[2]; e.yc = [L, e.rgb[0] - L, e.rgb[2] - L];
  });
  list.A = Uint8Array.from(list, e => e.a); list.B = Uint8Array.from(list, e => e.b); list.F = Uint8Array.from(list, e => Math.round(e.f * 255));
  return list;
}
const PALS = { 6: makePalette(6), 9: makePalette(9), 48: makePalette(48), 128: makePalette(128) };
// 每个调色板配一张 32×32×32 的查找表：给定颜色直接查出最接近的基色，基色再多也不会变慢
function cubeFor(pal) {
  if (pal.cube) return pal.cube;
  const cube = new Uint8Array(32768);
  for (let r = 0; r < 32; r++) for (let g = 0; g < 32; g++) for (let b = 0; b < 32; b++) {
    const er = r * 8 + 4, eg = g * 8 + 4, eb = b * 8 + 4, L = .3 * er + .59 * eg + .11 * eb;
    let best = 0, bd = 1e12;
    for (let p = 0; p < pal.length; p++) {     // 色偏的权重高于亮度差，灰色才会优先用黑白去混
      const q = pal[p].yc, dL = L - q[0], dCr = (er - L) - q[1], dCb = (eb - L) - q[2];
      const e = dL * dL + 4 * dCr * dCr + 2 * dCb * dCb;
      if (e < bd) { bd = e; best = p; }
    }
    cube[r << 10 | g << 5 | b] = best;
  }
  return pal.cube = cube;
}
// exact = true：不压缩、不扩散，每个像素直接取最接近的原色（测试图用，文字和线条才干净）
function dither(img, exact, pal = PALS[6]) {     // Floyd–Steinberg 误差扩散，返回每像素的调色板下标
  const W = img.width, H = img.height, cube = cubeFor(pal);
  const d = new Float32Array(W * H * 3), out = new Uint8Array(W * H), px = img.data, t = [0, 0, 0];
  for (let i = 0; i < W * H; i++) {
    if (exact) { t[0] = px[i*4]; t[1] = px[i*4+1]; t[2] = px[i*4+2]; } else toPanel(px[i*4], px[i*4+1], px[i*4+2], t);
    d[i*3] = t[0]; d[i*3+1] = t[1]; d[i*3+2] = t[2];
  }
  const q5 = v => v <= 0 ? 0 : v >= 255 ? 31 : v >> 3;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    const best = cube[q5(d[i]) << 10 | q5(d[i+1]) << 5 | q5(d[i+2])];
    out[y * W + x] = best;
    if (exact) continue;
    const rgb = pal[best].rgb;
    for (let c = 0; c < 3; c++) {            // 误差扩散，限幅防止拖尾
      const e = Math.max(-90, Math.min(90, d[i+c] - rgb[c]));
      if (x + 1 < W) d[i + 3 + c] += e * 7/16;
      if (y + 1 < H) {
        if (x > 0) d[i + (W-1)*3 + c] += e * 3/16;
        d[i + W*3 + c] += e * 5/16;
        if (x + 1 < W) d[i + (W+1)*3 + c] += e * 1/16;
      }
    }
  }
  return out;
}

const work = document.createElement('canvas'); work.width = W; work.height = H;
const wctx = work.getContext('2d', { willReadFrequently: true });
const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;

const SAMPLES = [
  function bars(g) {              // 竖色带：配合下一张可覆盖 36 种旧色→新色组合
    PAL.forEach((c, k) => { g.fillStyle = css(c); g.fillRect(k * LW / 6, 0, LW / 6, LH); });
  },
  function stripes(g) {           // 横色带
    PAL.forEach((c, k) => { g.fillStyle = css(c); g.fillRect(0, Math.round(k * LH / 6), LW, Math.ceil(LH / 6)); });
  },
  function lines(g) {             // 文字与细线：看边缘和小字
    g.fillStyle = '#fff'; g.fillRect(0, 0, LW, LH); g.fillStyle = '#000'; g.textBaseline = 'alphabetic';
    let y = 0;
    [52, 38, 28, 20, 15].forEach(px => { y += px * 1.45; g.font = `600 ${px}px "PingFang SC", "Helvetica Neue", Arial, sans-serif`; g.fillText('Spectra 6 电子纸 0123', 24, y); });
    const s = LH / 800, bh = Math.round(150 * s);      // 屏幕比 3:4 矮时，三组线条整体往上收（线宽不变）
    for (let k = 0; k < 6; k++) { g.fillStyle = css(PAL[[0, 3, 4, 5, 2, 0][k]]); for (let x = 0; x < 84; x += (k + 1) * 2) g.fillRect(24 + k * 94 + x, Math.round(300 * s), k + 1, bh); }
    g.fillStyle = '#000';
    for (let k = 0; k < 6; k++) { for (let yy = 0; yy < 84; yy += (k + 1) * 2) g.fillRect(24 + k * 94, Math.round(480 * s) + yy, 84, k + 1); }
    for (let yy = 0; yy < 14; yy++) for (let x = 0; x < 46; x++) { g.fillStyle = (x + yy) % 2 ? '#000' : '#fff'; g.fillRect(24 + x * 12, Math.round(600 * s) + yy * 12, 12, 12); }
  },
  function white(g) { g.fillStyle = css(PAL[1]); g.fillRect(0, 0, LW, LH); },
  function gray(g) {
    const gr = g.createLinearGradient(0, 0, LW, 0); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff');
    g.fillStyle = gr; g.fillRect(0, 0, LW, LH / 2);
    const hue = g.createLinearGradient(0, 0, LW, 0);
    ['#f00', '#ff0', '#0f0', '#0ff', '#00f', '#f0f', '#f00'].forEach((c, k) => hue.addColorStop(k / 6, c));
    g.fillStyle = hue; g.fillRect(0, LH / 2, LW, LH / 2);
    const fade = g.createLinearGradient(0, LH / 2, 0, LH); fade.addColorStop(0, 'rgba(255,255,255,.9)');
    fade.addColorStop(.5, 'rgba(255,255,255,0)'); fade.addColorStop(.5, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,.9)');
    g.fillStyle = fade; g.fillRect(0, LH / 2, LW, LH / 2);
  },
];

// 图库。每张图只记下“怎么画”（draw）和是否按测试图处理（exact）；面板分辨率的抖动结果用到时才算，并只保留最近几张
const images = [];
const small = document.createElement('canvas'); small.width = 150; small.height = Math.round(150 * H / W);   // 缩略图和屏幕同比例
const sctxSmall = small.getContext('2d', { willReadFrequently: true });
function sourceData(id, canvas, cx) {
  cx.globalAlpha = 1; cx.clearRect(0, 0, canvas.width, canvas.height); images[id].draw(cx, canvas.width, canvas.height);
  return cx.getImageData(0, 0, canvas.width, canvas.height);
}
const idxCache = new Map();
function getIdx(id, key) {                    // key：基色数量（6 / 9 / 48 / 128）或 'by'（黑黄两色）
  const k = id + ':' + key;
  if (idxCache.has(k)) { const v = idxCache.get(k); idxCache.delete(k); idxCache.set(k, v); return v; }
  const img = sourceData(id, work, wctx);
  const v = key === 'by' ? ditherBY(img, images[id].exact) : dither(img, images[id].exact, PALS[key]);
  idxCache.set(k, v);
  if (idxCache.size > 10) idxCache.delete(idxCache.keys().next().value);
  return v;
}
const btns = [], addBtn = document.getElementById('add');

// 缩略图的悬停提示和读屏文字跟着语言走；title 可以是 {en, zh}
const titleButton = b => { b.title = nm(b._title); b.setAttribute('aria-label', tr('Show: ', '换成：') + nm(b._title)); };
function addImage(draw, title, cat, exact) {
  const id = images.push({ draw, exact: !!exact }) - 1;
  // 缩略图：只做色域压缩，不抖动（这么小的图抖动后只剩噪点）
  const im = sourceData(id, small, sctxSmall), d = im.data, t = [0, 0, 0];
  if (!exact) for (let i = 0; i < d.length; i += 4) { toPanel(d[i], d[i + 1], d[i + 2], t); d[i] = t[0]; d[i + 1] = t[1]; d[i + 2] = t[2]; }
  const c = document.createElement('canvas'); c.width = small.width; c.height = small.height; c.getContext('2d').putImageData(im, 0, 0);
  const b = document.createElement('button'); b.appendChild(c);
  b._title = title; titleButton(b);
  b.onclick = () => startRefresh(id);
  btns[id] = b;
  if (cat === 'mine') addBtn.parentNode.insertBefore(b, addBtn); else document.getElementById('g-' + cat).appendChild(b);
  return id;
}
// 照片：居中裁剪铺满屏幕。内置素材：按 LW×LH 的逻辑坐标画，放大到目标尺寸
const coverOf = im => (g, w, h) => {
  const s = Math.max(w / im.width, h / im.height), dw = im.width * s, dh = im.height * s;
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
};
const logicalOf = fn => (g, w, h) => { g.save(); g.scale(w / LW, h / LH); fn(g); g.restore(); };
const loadImage = src => new Promise((ok, fail) => {
  const im = new Image(); im.onload = () => ok(im); im.onerror = fail; im.src = src;
});

const fileInput = document.getElementById('file');
addBtn.onclick = () => fileInput.click();
fileInput.onchange = () => {
  const f = fileInput.files[0]; if (!f) return;
  const url = URL.createObjectURL(f); fileInput.value = '';
  loadImage(url).then(im => { startRefresh(addImage(coverOf(im), { en: 'Uploaded image', zh: '上传的图片' }, 'mine')); });
};

// ---------- 播放 ----------
const ctx = document.getElementById('screen').getContext('2d');
// 面板像素先画到 W×H 的离屏画布，再按实际显示尺寸高质量缩放，避免抖动图案缩小后出现杂纹
const panel = document.createElement('canvas'); panel.width = W; panel.height = H;
const pctx = panel.getContext('2d');
function blit() {
  const c = ctx.canvas, dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(panel, 0, 0, w, h);
}
const frame = new ImageData(W, H), frame32 = new Uint32Array(frame.data.buffer);
// 每个像素：旧状态 (A, B, 比例) → 新基色 (a, b, 比例)。四种“旧→新”组合各有一条轨迹，按比例混合
const N = W * H;
const c00 = new Uint8Array(N), c01 = new Uint8Array(N), c10 = new Uint8Array(N), c11 = new Uint8Array(N);
const wOld = new Uint8Array(N), wNew = new Uint8Array(N);     // 旧状态里 B 的占比、新基色里 b 的占比（0–255）
function mix4(p00, p01, p10, p11, v, w) {
  const a = (255 - v) * (255 - w), b = (255 - v) * w, c = v * (255 - w), d = v * w;
  const r = ((p00 & 255) * a + (p01 & 255) * b + (p10 & 255) * c + (p11 & 255) * d + 32512) / 65025 | 0;
  const g = ((p00 >> 8 & 255) * a + (p01 >> 8 & 255) * b + (p10 >> 8 & 255) * c + (p11 >> 8 & 255) * d + 32512) / 65025 | 0;
  const bl = ((p00 >> 16 & 255) * a + (p01 >> 16 & 255) * b + (p10 >> 16 & 255) * c + (p11 >> 16 & 255) * d + 32512) / 65025 | 0;
  return (255 << 24) | (bl << 16) | (g << 8) | r;
}
const pixelColor = (i, k) => !wOld[i] && !wNew[i] ? LUT[k * NC + c00[i]]
  : mix4(LUT[k * NC + c00[i]], LUT[k * NC + c01[i]], LUT[k * NC + c10[i]], LUT[k * NC + c11[i]], wOld[i], wNew[i]);
// 所选像素的四种组合和各自的占比
function selCombos() {
  const i = sel.y * W + sel.x, v = wOld[i] / 255, w = wNew[i] / 255;
  const list = [[c00[i], (1 - v) * (1 - w)], [c01[i], (1 - v) * w], [c10[i], v * (1 - w)], [c11[i], v * w]];
  let main = list[0]; for (const e of list) if (e[1] > main[1]) main = e;
  return { i, list, main: main[0] };
}
const el = id => document.getElementById(id);
const state = { to: 0, t: T_END, playing: false, lastStep: -1, lastNow: 0, dirty: true };

// ---------- 刷新方式：每个像素走同一套波形，起始时间按延迟图错开 ----------
const dly = new Uint16Array(W * H);          // 每像素延迟，单位是 10 ms 的步数
let T_TOTAL = T_END, maxDly = 0;             // 整屏总时长（波形时间）= 波形 + 最大延迟
let dlyMode = null;
function buildDelay(mode) {
  if (mode === dlyMode) return;
  dlyMode = mode;
  if (mode !== 'clock' && mode !== 'cloud') { dly.fill(0); maxDly = 0; return; }
  // 拼接屏的每块面板有自己的控制器，延迟图在每块里各算一遍（下面的 y 是块内的行号）
  for (let t = 0; t < TILES; t++) {
    const y0 = t * TH;
    if (mode === 'clock') {                  // 视频实测：以 (0.516, 0.476) 为中心，从 6 点方向逆时针扫一圈 5.44 s
      const cx = .516 * W, cy = .476 * TH;
      for (let y = 0; y < TH; y++) for (let x = 0; x < W; x++) {
        let a = Math.atan2(-(x - cx), y - cy); if (a < 0) a += 2 * Math.PI;
        dly[(y0 + y) * W + x] = Math.round((1 - a / (2 * Math.PI)) * 5.44 / DT);
      }
    } else {                                 // 云雾。视频实测：约 2.6 s 的平滑渐变，上早下晚，带逐像素颗粒
      const G = 7 + 11 * t, grid = (gx, gy, o) => rnd(gx, gy, o);
      const noise = (u, v, o) => {           // 平滑的值噪声
        const x0 = Math.floor(u), y0 = Math.floor(v), fx = smooth(u - x0), fy = smooth(v - y0);
        return (grid(x0, y0, o) * (1 - fx) + grid(x0 + 1, y0, o) * fx) * (1 - fy) + (grid(x0, y0 + 1, o) * (1 - fx) + grid(x0 + 1, y0 + 1, o) * fx) * fy;
      };
      const cell = Math.max(W, TH) / 4;      // 噪声格子：长边分 4 格（3:4 竖屏就是横 3 格、竖 4 格）
      const f = new Float32Array(W * TH); let lo = 1e9, hi = -1e9;
      for (let y = 0; y < TH; y++) for (let x = 0; x < W; x++) {
        const u = x / cell, v = y / cell;
        const val = .9 * y / TH + .55 * noise(u, v, G) + .25 * noise(u * 2.3, v * 2.3, G + 5);
        f[y * W + x] = val; if (val < lo) lo = val; if (val > hi) hi = val;
      }
      let seed = 12345 + t;
      for (let i = 0; i < f.length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        dly[y0 * W + i] = Math.round(((f[i] - lo) / (hi - lo) * 2.5 + seed / 4294967296 * .12) / DT);
      }
    }
  }
  let max = 0;
  for (let i = 0; i < dly.length; i++) if (dly[i] > max) max = dly[i];
  maxDly = max;
}

// ---------- 横截面与波形 ----------
const NAMES = ['黑', '白', '黄', '红', '蓝', '绿'], PCOL = ['#f2f2ee', '#e3c62c', '#c2302a', '#2f52b8'];
const sel = { x: W >> 1, y: Math.round(H * .41) };
const screenEl = el('screen'), xg = el('xsec').getContext('2d'), wg = el('wave').getContext('2d');
const waveCache = document.createElement('canvas'); waveCache.width = 1200; waveCache.height = 330;
let waveKey = '';
const rnd = (a, b, c) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const rgbOf = u => `rgb(${u & 255},${(u >> 8) & 255},${(u >> 16) & 255})`;

function placeMark() {
  state.lastStep = -1;                         // 画框尺寸可能变了，重画一次
  const m = el('mark');
  m.style.left = (screenEl.offsetLeft + (sel.x + .5) / W * screenEl.clientWidth) + 'px';
  m.style.top = (screenEl.offsetTop + (sel.y + .5) / H * screenEl.clientHeight) + 'px';
}
function pick(e) {
  const r = screenEl.getBoundingClientRect();
  sel.x = Math.max(0, Math.min(W - 1, Math.floor((e.clientX - r.left) / r.width * W)));
  sel.y = Math.max(0, Math.min(H - 1, Math.floor((e.clientY - r.top) / r.height * H)));
  placeMark(); state.dirty = true;
}
screenEl.addEventListener('pointerdown', e => { screenEl.setPointerCapture(e.pointerId); pick(e); });
screenEl.addEventListener('pointermove', e => { if (e.buttons) pick(e); });
window.addEventListener('resize', placeMark);

// ---------- 逐粒子模拟：选中的像素和它左右两个邻居 ----------
// 每颗粒子单独积分自己的运动。液体很黏、粒子很小，惯性可以忽略：速度直接正比于受力（过阻尼）。
// 每一步对每颗粒子算：
//   · 电场力：所在像素电极的电压；靠近像素边界时混入邻居的电压（边缘电场）
//   · 空间电荷屏蔽：已经堆到电极上的带电粒子会削弱剩下的电场
//   · 屈服阈值：合力不够大就被液体和壁面“粘住”不动（双稳态的来源）
//   · 重力 / 浮力：很小的向下的力，远低于屈服阈值，所以静止时粒子不会沉
//   · 布朗运动：只在粒子已经动起来时加上随机位移
//   · 堆积：同一竖列里粒子不能重叠，先到电极的占前排
// 每颗粒子的迁移率和阈值都带一点个体差异。电荷、迁移率、阈值的数值沿用整屏模型里反推的那一套。
const MP = { perType: 220, cols: 11, fringe: 0.14, screen: 0.04, gravity: 0.15, brown: 0.012, snapEvery: 50 };
const micro = { key: null, step: -1, parts: null, snaps: [], rng: 1 };
function mrand() { micro.rng = (micro.rng * 1664525 + 1013904223) >>> 0; return micro.rng / 4294967296; }
function mgauss() { return (mrand() + mrand() + mrand() + mrand() - 2) * 1.732; }
const microPixels = () => [-1, 0, 1].map(d => sel.y * W + Math.max(0, Math.min(W - 1, sel.x + d)));
// 像素 i 的主要“旧状态→新颜色”组合（中间色取占比大的那条）
function mainCombo(i) { const v = wOld[i] / 255, w = wNew[i] / 255; const c = [[c00[i], (1 - v) * (1 - w)], [c01[i], (1 - v) * w], [c10[i], v * (1 - w)], [c11[i], v * w]]; let m = c[0]; for (const e of c) if (e[1] > m[1]) m = e; return m[0]; }

function microInit() {
  const px = microPixels(), n = MP.perType * 4 * 3;
  const P = { n, x: new Float32Array(n), z: new Float32Array(n), q: new Uint8Array(n), pix: new Uint8Array(n), mob: new Float32Array(n), th: new Float32Array(n), dx: new Float32Array(n), dz: new Float32Array(n) };
  micro.rng = 20241 + sel.x * 7919 + sel.y * 104729;
  let k = 0;
  px.forEach((i, j) => {
    const z0 = SZ[mainCombo(i) / 6 | 0];        // 从旧状态的静止排布出发
    for (let q = 0; q < 4; q++) for (let m = 0; m < MP.perType; m++, k++) {
      P.q[k] = q; P.pix[k] = j; P.x[k] = mrand(); P.z[k] = z0[q] + (mrand() - .5) * LAYER;
      P.mob[k] = Math.exp(0.16 * mgauss()); P.th[k] = VTH[q] * (1 + 0.06 * mgauss());
      P.dx[k] = P.x[k]; P.dz[k] = P.z[k];       // 画面上的位置（做一点平滑）
    }
  });
  micro.parts = P; micro.step = 0; micro.snaps = [];
  micro.combos = px.map(mainCombo); micro.dly = px.map(i => dly[i]); micro.col = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; micro.V = [0, 0, 0];
  microPack(P); microSnap();
}
function microSnap() { micro.snaps[micro.step / MP.snapEvery] = { x: micro.parts.x.slice(), z: micro.parts.z.slice(), rng: micro.rng }; }
// 堆积：每个像素分成若干竖列，列内按高度排序，从上、下两端各自排开
function microPack(P) {
  const C = MP.cols, lists = Array.from({ length: 3 * C }, () => []);
  for (let k = 0; k < P.n; k++) lists[P.pix[k] * C + Math.min(C - 1, P.x[k] * C | 0)].push(k);
  micro.lists = lists;
  for (const L of lists) {
    L.sort((a, b) => P.z[b] - P.z[a]);
    const slot = 0.74 / Math.max(1, L.length);
    for (let r = 0; r < L.length; r++) { const k = L[r]; if (P.z[k] > 1 - r * slot) P.z[k] = 1 - r * slot; }
    for (let r = L.length - 1, b = 0; r >= 0; r--, b++) { const k = L[r]; if (P.z[k] < b * slot) P.z[k] = b * slot; }
  }
}
function microStep(k) {                        // k：温度和波形拉伸合起来的速度系数
  const P = micro.parts, LAST = STEPS - 1, s = micro.step;
  const V = micro.combos.map((c, j) => VT[Math.min(LAST, Math.max(0, s - micro.dly[j])) * NC + c]);
  micro.V = V;
  // 空间电荷：每个像素上三分之一和下三分之一里的净电荷
  const net = [0, 0, 0];
  for (let i = 0; i < P.n; i++) { const z = P.z[i]; if (z > .67) net[P.pix[i]] += Q[P.q[i]]; else if (z < .33) net[P.pix[i]] -= Q[P.q[i]]; }
  const F = MP.fringe;
  for (let i = 0; i < P.n; i++) {
    const j = P.pix[i], q = P.q[i], x = P.x[i];
    let v = V[j];
    if (x < F) v += (V[Math.max(0, j - 1)] - v) * .5 * (1 - x / F);            // 边缘电场：靠近边界时感受到邻居的电压
    else if (x > 1 - F) v += (V[Math.min(2, j + 1)] - v) * .5 * (1 - (1 - x) / F);
    v -= MP.screen * 15 * net[j] / (MP.perType * 2);                           // 空间电荷屏蔽
    const force = Q[q] * v - MP.gravity * (q === 0 ? 1.6 : 1);                 // 电场力 + 重力（白粒子更重）
    const mag = Math.abs(force) - P.th[i];
    if (mag <= 0) continue;                                                     // 没超过屈服阈值：粘住不动
    P.z[i] += Math.sign(force) * SPD[q] * mag / (15 - VTH[q]) * P.mob[i] * k * DT + MP.brown * mgauss() * Math.sqrt(DT);
  }
  microPack(P);
  micro.step++;
  if (micro.step % MP.snapEvery === 0) microSnap();
}
// 由粒子分布算颜色：每一竖列从上往下看，彩色粒子滤光，白粒子把光反射回来
function microColors() {
  const P = micro.parts, C = MP.cols, c = [0, 0, 0];
  for (let j = 0; j < 3; j++) {
    const acc = [0, 0, 0];
    for (let col = 0; col < C; col++) {
      const L = micro.lists[j * C + col], per = Math.max(1, L.length / 4);
      let f = 1; const tau = [0, 0, 0, 0];
      for (const i of L) { if (f < .003) break; const q = P.q[i]; if (q === 0) f *= Math.exp(-6 / per); else tau[q] += 3 / per * f; }
      const y = 1 - Math.exp(-tau[1]), r = 1 - Math.exp(-tau[2]), b = 1 - Math.exp(-tau[3]);
      for (let ch = 0; ch < 3; ch++) {
        const c00_ = CORN[0][0][0][ch] * (1 - b) + CORN[0][0][1][ch] * b, c01_ = CORN[0][1][0][ch] * (1 - b) + CORN[0][1][1][ch] * b;
        const c10_ = CORN[1][0][0][ch] * (1 - b) + CORN[1][0][1][ch] * b, c11_ = CORN[1][1][0][ch] * (1 - b) + CORN[1][1][1][ch] * b;
        const lit = (c00_ * (1 - r) + c01_ * r) * (1 - y) + (c10_ * (1 - r) + c11_ * r) * y;
        acc[ch] += lit * (1 - f) + DARK[ch] * f;          // 没被白粒子挡住的光落到底部，几乎全被吸收
      }
    }
    micro.col[j] = acc.map(v => toSrgb(v / C));
  }
}

function drawXsec(gstep, force) {
  const sf = speedFactor(env.temp), k = sf * env.stretch;
  const key = [sel.x, sel.y, state.to, state.rev, el('mode').value, env.temp, env.comp].join('|');
  if (key !== micro.key) { micro.key = key; microInit(); force = true; }
  const target = Math.min(gstep, Math.round(T_TOTAL / DT));
  if (target < micro.step) {                   // 往回拖：从最近的快照恢复，再往前算
    const si = Math.floor(target / MP.snapEvery), sn = micro.snaps[si];
    micro.parts.x.set(sn.x); micro.parts.z.set(sn.z); micro.rng = sn.rng; micro.step = si * MP.snapEvery; microPack(micro.parts); force = true;
  }
  let budget = 160;                            // 每帧最多算这么多步，拖得太远时分几帧追上
  while (micro.step < target && budget--) microStep(k);
  const catching = micro.step < target;
  const P = micro.parts; let moving = catching ? 1 : 0;
  for (let i = 0; i < P.n; i++) { const d = P.z[i] - P.dz[i]; if (Math.abs(d) > 4e-4) { P.dz[i] += d * (force && !state.playing ? 1 : 0.45); moving++; } }
  if (!force && !moving && micro.drawn === micro.step) return;
  micro.drawn = micro.step;
  microColors();
  const px = microPixels(), cw = 384, gap = 24, top = 86, bot = 478, R = 3.3;
  xg.clearRect(0, 0, 1200, 540);
  for (let j = 0; j < 3; j++) {
    const L = j * (cw + gap) + 12, mc = micro.col[j];
    xg.fillStyle = rgbOf(pixelColor(px[j], Math.min(STEPS - 1, Math.max(0, gstep - micro.dly[j])))); xg.fillRect(L, 8, cw, 12);   // 整屏模型的颜色
    xg.fillStyle = `rgb(${mc[0]},${mc[1]},${mc[2]})`; xg.fillRect(L, 24, cw, 44);                                                   // 由粒子算出的颜色
    xg.fillStyle = 'rgba(128,128,128,.14)'; xg.fillRect(L, top, cw, bot - top);
    xg.fillStyle = 'rgba(128,128,128,.6)'; xg.fillRect(L, top - 6, cw, 3);
    const v = micro.V[j], a = .25 + .75 * Math.abs(v) / 15;
    xg.fillStyle = v > 0 ? `rgba(200,60,50,${a})` : v < 0 ? `rgba(50,90,200,${a})` : 'rgba(128,128,128,.35)';
    xg.fillRect(L, bot + 8, cw, 14);
    if (j === 1) { xg.strokeStyle = cssVar('--accent'); xg.lineWidth = 3; xg.strokeRect(L - 5, 3, cw + 10, bot + 26); }
  }
  xg.strokeStyle = 'rgba(0,0,0,.35)'; xg.lineWidth = .7;
  for (let q = 0; q < 4; q++) {                // 按粒子种类分批画
    xg.fillStyle = PCOL[q]; xg.globalAlpha = q ? .82 : 1; xg.beginPath();
    for (let i = 0; i < P.n; i++) {
      if (P.q[i] !== q) continue;
      const x = P.pix[i] * (cw + gap) + 12 + R + P.x[i] * (cw - 2 * R), y = bot - R - Math.max(0, Math.min(1, P.dz[i])) * (bot - top - 2 * R);
      xg.moveTo(x + R, y); xg.arc(x, y, R, 0, 7);
    }
    xg.fill(); xg.stroke();
  }
  xg.globalAlpha = 1;
  const v = micro.V[1], vText = (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(v % 1 ? 1 : 0) + ' V';
  if (el('xv').textContent !== vText) el('xv').textContent = vText;
}

// ---------- 一小块区域的逐粒子模拟：48×48 个像素，每个像素都用粒子算 ----------
// 物理和上面三像素的模拟相同（电场力、四周邻居的边缘电场、空间电荷屏蔽、屈服阈值、重力、布朗运动、堆积、个体差异），
// 只是每个像素的粒子少一些：分成 2×2 个小格，每格每种 3 颗，共 48 颗。颜色按小格算，所以能看到像素内部靠边的地方被邻居带偏。
const PT = { n: 48, sub: 2, per: 3, snapEvery: 100, fringe: 0.13 };   // fringe：边缘电场伸进像素多深（占像素宽度的比例，估计值）
const patch = { key: null };
function patchInit() {
  const n = PT.n, S = PT.sub, B = PT.per * 4, npx = n * n, nsc = npx * S * S, N = nsc * B, F = PT.fringe;
  const x0 = Math.max(0, Math.min(W - n, sel.x - (n >> 1))), y0 = Math.max(0, Math.min(H - n, sel.y - (n >> 1)));
  const p = { n, S, B, npx, nsc, N, x0, y0, z: new Float32Array(N), q: new Uint8Array(N), pix: new Int32Array(N), mob: new Float32Array(N), th: new Float32Array(N),
    nbx: new Int32Array(N), wx: new Float32Array(N), nby: new Int32Array(N), wy: new Float32Array(N), ord: new Int32Array(N),
    combo: new Int32Array(npx), dl: new Int32Array(npx), V: new Float32Array(npx), net: new Float32Array(npx), idx: new Int32Array(npx), snaps: [], step: 0 };
  micro.rng = 9173 + sel.x * 7919 + sel.y * 104729;
  for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
    const P = py * n + px, i = (y0 + py) * W + x0 + px; p.idx[P] = i; p.combo[P] = mainCombo(i); p.dl[P] = dly[i];
    const z0 = SZ[p.combo[P] / 6 | 0];
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const base = ((P * S + sy) * S + sx) * B;
      for (let t = 0; t < 4; t++) for (let m = 0; m < PT.per; m++) {
        const k = base + t * PT.per + m, u = (sx + mrand()) / S, v = (sy + mrand()) / S;
        p.q[k] = t; p.pix[k] = P; p.ord[k] = k; p.z[k] = z0[t] + (mrand() - .5) * LAYER;
        p.mob[k] = Math.exp(0.16 * mgauss()); p.th[k] = VTH[t] * (1 + 0.06 * mgauss());
        p.nbx[k] = u < F ? (px > 0 ? P - 1 : P) : u > 1 - F ? (px < n - 1 ? P + 1 : P) : P; p.wx[k] = u < F ? .5 * (1 - u / F) : u > 1 - F ? .5 * (1 - (1 - u) / F) : 0;
        p.nby[k] = v < F ? (py > 0 ? P - n : P) : v > 1 - F ? (py < n - 1 ? P + n : P) : P; p.wy[k] = v < F ? .5 * (1 - v / F) : v > 1 - F ? .5 * (1 - (1 - v) / F) : 0;
      }
    }
  }
  p.rng = micro.rng; Object.assign(patch, p); patchPack(); patch.snaps[0] = { z: patch.z.slice(), rng: patch.rng };
  patch.simImg = new ImageData(n * S, n * S); patch.refImg = new ImageData(n, n);
  patch.simC = Object.assign(document.createElement('canvas'), { width: n * S, height: n * S }); patch.refC = Object.assign(document.createElement('canvas'), { width: n, height: n });
}
function patchPack() {                         // 每个小格里的粒子按高度排好，再从上、下两端排开
  const { z, ord, B, nsc } = patch, slot = 0.74 / B;
  for (let c = 0; c < nsc; c++) {
    const b = c * B;
    for (let i = b + 1; i < b + B; i++) { const v = ord[i], zv = z[v]; let j = i - 1; while (j >= b && z[ord[j]] < zv) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = v; }
    for (let r = 0; r < B; r++) { const k = ord[b + r], cap = 1 - r * slot; if (z[k] > cap) z[k] = cap; }
    for (let r = B - 1, f = 0; r >= 0; r--, f++) { const k = ord[b + r], flo = f * slot; if (z[k] < flo) z[k] = flo; }
  }
}
function patchStep(kk) {
  const { z, q, pix, mob, th, nbx, wx, nby, wy, V, net, combo, dl, npx, N, B } = patch, LAST = STEPS - 1, s = patch.step, sq = Math.sqrt(DT);
  for (let P = 0; P < npx; P++) { let t = s - dl[P]; t = t < 0 ? 0 : t > LAST ? LAST : t; V[P] = VT[t * NC + combo[P]]; net[P] = 0; }
  for (let i = 0; i < N; i++) { const zi = z[i]; if (zi > .67) net[pix[i]] += Q[q[i]]; else if (zi < .33) net[pix[i]] -= Q[q[i]]; }
  let r = patch.rng;
  for (let i = 0; i < N; i++) {
    const P = pix[i], t = q[i]; let v = V[P];
    v += wx[i] * (V[nbx[i]] - v) + wy[i] * (V[nby[i]] - V[P]);                 // 四周邻居的边缘电场
    v -= MP.screen * 15 * net[P] / (B * 2);                                     // 空间电荷屏蔽（每个像素每种 B 颗）
    const force = Q[t] * v - MP.gravity * (t === 0 ? 1.6 : 1), mag = Math.abs(force) - th[i];
    if (mag <= 0) continue;                                                     // 没超过屈服阈值：粘住不动
    r = (r * 1664525 + 1013904223) >>> 0; const g1 = r / 4294967296; r = (r * 1664525 + 1013904223) >>> 0;
    z[i] += (force > 0 ? 1 : -1) * SPD[t] * mag / (15 - VTH[t]) * mob[i] * kk * DT + MP.brown * (g1 + r / 4294967296 - 1) * 2.45 * sq;
  }
  patch.rng = r; patchPack(); patch.step++;
  if (patch.step % PT.snapEvery === 0) patch.snaps[patch.step / PT.snapEvery] = { z: z.slice(), rng: r };
}
function drawPatch(gstep) {
  const key = [sel.x, sel.y, state.to, state.rev, el('mode').value, env.temp, env.comp].join('|');
  if (key !== patch.key) { patchInit(); patch.key = key; }
  const kk = speedFactor(env.temp) * env.stretch, target = Math.min(gstep, Math.round(T_TOTAL / DT));
  if (target < patch.step) { const si = Math.floor(target / PT.snapEvery), sn = patch.snaps[si]; patch.z.set(sn.z); patch.rng = sn.rng; patch.step = si * PT.snapEvery; patchPack(); }
  const t0 = performance.now();
  while (patch.step < target && performance.now() - t0 < 22) patchStep(kk);     // 每帧最多算 22 毫秒，拖得远时分几帧追上
  // 颜色：每个小格从上往下看
  const { z, q, ord, B, n, S, nsc } = patch, im = new Uint32Array(patch.simImg.data.buffer), side = n * S, per = PT.per;
  for (let c = 0; c < nsc; c++) {
    let f = 1, ty = 0, tr = 0, tb = 0;
    for (let r = 0; r < B && f > .003; r++) { const k = ord[c * B + r], t = q[k]; if (t === 0) f *= Math.exp(-6 / per); else if (t === 1) ty += 3 / per * f; else if (t === 2) tr += 3 / per * f; else tb += 3 / per * f; }
    const y = 1 - Math.exp(-ty), rr = 1 - Math.exp(-tr), b = 1 - Math.exp(-tb); let out = 255 << 24;
    for (let ch = 0; ch < 3; ch++) {
      const a00 = CORN[0][0][0][ch] * (1 - b) + CORN[0][0][1][ch] * b, a01 = CORN[0][1][0][ch] * (1 - b) + CORN[0][1][1][ch] * b;
      const a10 = CORN[1][0][0][ch] * (1 - b) + CORN[1][0][1][ch] * b, a11 = CORN[1][1][0][ch] * (1 - b) + CORN[1][1][1][ch] * b;
      out |= toSrgb(((a00 * (1 - rr) + a01 * rr) * (1 - y) + (a10 * (1 - rr) + a11 * rr) * y) * (1 - f) + DARK[ch] * f) << (8 * ch);
    }
    const P = c / (S * S) | 0, sub = c % (S * S), px = P % n, py = P / n | 0;
    im[(py * S + (sub / S | 0)) * side + px * S + sub % S] = out;
  }
  const ref = new Uint32Array(patch.refImg.data.buffer), LAST = STEPS - 1;
  for (let P = 0; P < patch.npx; P++) { let t = gstep - patch.dl[P]; t = t < 0 ? 0 : t > LAST ? LAST : t; ref[P] = pixelColor(patch.idx[P], t); }
  const put = (id, c, img) => { c.getContext('2d').putImageData(img, 0, 0); const g = el(id).getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, 480, 480); };
  put('patchSim', patch.simC, patch.simImg); put('patchRef', patch.refC, patch.refImg);
  const pct = Math.round(patch.step / Math.max(1, target) * 100), kp = (patch.N / 1000).toFixed(0);
  const info = patch.step < target ? tr(`Particle simulation · computing ${pct}%`, `逐粒子模拟 · 正在计算 ${pct}%`)
    : tr(`Particle simulation · ${n}×${n} pixels, ${kp}k particles`, `逐粒子模拟 · ${n}×${n} 像素，${kp} 千颗粒子`);
  if (el('patchInfo').textContent !== info) el('patchInfo').textContent = info;
}

function drawWave(step) {
  const sc = selCombos(), combo = sc.main, key = combo + el('mode').value + cssVar('--ink') + LANG;
  if (key !== waveKey) {                       // 曲线只在换像素或换图时重画
    waveKey = key;
    const g = waveCache.getContext('2d'), ink = cssVar('--ink'), muted = cssVar('--muted');
    g.clearRect(0, 0, 1200, 330);
    let px = 0;
    PHASES.forEach(p => { const x = p.end / T_END * 1200; g.globalAlpha = .13; g.fillStyle = p.color; g.fillRect(px, 0, x - px, 330); px = x; });
    g.globalAlpha = 1; g.font = '22px ' + cssVar('--font'); g.fillStyle = muted;
    g.fillText(tr('Drive voltage (estimated)  +15 V', '驱动电压（推测）  +15 V'), 12, 30); g.fillText('−15 V', 12, 142); g.fillText(tr('Visible color R G B (from the particle layout)', '看到的颜色 R G B（由粒子排布算出）'), 12, 188);
    g.strokeStyle = muted; g.lineWidth = 1; g.setLineDash([6, 6]);
    g.beginPath(); g.moveTo(0, 86); g.lineTo(1200, 86); g.stroke(); g.setLineDash([]);
    g.strokeStyle = ink; g.lineWidth = 2; g.beginPath();
    for (let k = 0; k < STEPS; k++) {
      const x = k / (STEPS - 1) * 1200, y = 86 - VT[k * NC + combo] / 15 * 44;
      if (k) { g.lineTo(x, g._y); g.lineTo(x, y); } else g.moveTo(x, y);
      g._y = y;
    }
    g.stroke();
    ['#d23c32', '#2f9a4f', '#3a62d8'].forEach((col, c) => {
      g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath();
      for (let k = 0; k < STEPS; k += 2) {
        const val = (LUT[k * NC + combo] >> (8 * c)) & 255, x = k / (STEPS - 1) * 1200, y = 318 - val / 255 * 118;
        k ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    });
  }
  wg.clearRect(0, 0, 1200, 330); wg.drawImage(waveCache, 0, 0);
  const x = step / (STEPS - 1) * 1200;
  wg.fillStyle = cssVar('--ink'); wg.fillRect(x - 1.5, 0, 3, 330);
  const oa = c00[sc.i] / 6 | 0, ob = c10[sc.i] / 6 | 0, vo = wOld[sc.i] / 255;
  const oldTxt = vo ? `${stateName(oa)} ${Math.round((1 - vo) * 100)}% + ${stateName(ob)} ${Math.round(vo * 100)}%` : stateName(oa);
  const newTxt = nm(state.pal ? state.pal[state.tg[sc.i]].name : NAME6[state.tg ? state.tg[sc.i] : c00[sc.i] % 6]);
  // 大屏按 sim × sim 个面板像素一格模拟时，报的是这一格覆盖的面板行列
  const span = v => SIM > 1 ? `${v * SIM + 1}–${v * SIM + SIM}` : v + 1;
  el('selinfo').textContent = SIM > 1
    ? tr(`Pixels at rows ${span(sel.y)}, columns ${span(sel.x)}: was ${oldTxt} → target ${newTxt}`, `第 ${span(sel.y)} 行、第 ${span(sel.x)} 列的像素：原来 ${oldTxt} → 目标 ${newTxt}`)
    : tr(`Pixel at row ${sel.y + 1}, column ${sel.x + 1}: was ${oldTxt} → target ${newTxt}`, `第 ${sel.y + 1} 行、第 ${sel.x + 1} 列的像素：原来 ${oldTxt} → 目标 ${newTxt}`);
}

// 屏幕上每个像素当前的状态（两种基本状态 + 比例），以及这次换图开始前的状态
const curA = new Uint8Array(N), curB = new Uint8Array(N), curF = new Uint8Array(N);
let fromA = new Uint8Array(N), fromB = new Uint8Array(N), fromF = new Uint8Array(N);
const settled = s => s === 2 || s === 12;     // 黑黄快刷的两种稳定状态
function pickProfile() {                      // 选波形方案；黑黄快刷遇到还没清理过的像素时用“进入”版
  let name = MODES[el('mode').value][0];
  if (name === 'by') for (let i = 0; i < N; i++) if (!settled(fromA[i]) || (fromF[i] && !settled(fromB[i]))) { name = 'byEnter'; break; }
  if (PROFILES[name] !== prof) { prof = PROFILES[name]; build(); buildBar(); }
  T_TOTAL = T_END + maxDly * DT;
}
function applyTransition() {                  // 按当前刷新方式和基色数量，从旧状态换到图片 state.to
  pickProfile();
  const by = MODES[el('mode').value][0] === 'by', pal = by ? null : PALS[+el('ncol').value];
  const tg = getIdx(state.to, by ? 'by' : +el('ncol').value);
  state.pal = pal; state.tg = tg;
  for (let i = 0; i < N; i++) {
    const a = by ? tg[i] : pal.A[tg[i]], b = by ? a : pal.B[tg[i]], f = by ? 0 : pal.F[tg[i]];
    const oa = fromA[i], ob = fromB[i];
    c00[i] = oa * 6 + a; c01[i] = oa * 6 + b; c10[i] = ob * 6 + a; c11[i] = ob * 6 + b;
    wOld[i] = fromF[i]; wNew[i] = f;
    curA[i] = prof.next(oa, a); curB[i] = prof.next(ob, b); curF[i] = f;
  }
  state.lastStep = -1; state.dirty = true; waveKey = ''; state.rev = (state.rev || 0) + 1;
  btns.forEach((btn, k) => btn.classList.toggle('current', k === state.to));
  showView();
}
function startRefresh(to) {
  fromA = curA.slice(); fromB = curB.slice(); fromF = curF.slice(); state.to = to;
  buildDelay(MODES[el('mode').value][1]);      // 刷新方式和基色数量在这里生效：改了选项只影响下一次换图
  applyTransition();
  state.t = 0; state.playing = true; state.lastNow = performance.now();
}

// 拼接屏：两块面板之间的拼缝，画在面板画布上，2D、真实场景和 3D 都能看到
function drawSeams() {
  if (TILES < 2 || !D.seam) return;
  const s = D.seam / SIM;
  for (let t = 1; t < TILES; t++) {
    const y = t * TH;
    pctx.fillStyle = '#9da3a8'; pctx.fillRect(0, y - s / 2 - .6, W, s + 1.2);   // 两块面板各自不显示的窄边
    pctx.fillStyle = '#3b4046'; pctx.fillRect(0, y - s / 4, W, s / 2);           // 中间的缝
  }
}
function render() {
  const LAST = STEPS - 1, gstep = Math.max(0, Math.round(state.t / DT));
  const changed = gstep !== state.lastStep;
  if (changed) {
    for (let i = 0; i < N; i++) {
      let k = gstep - dly[i]; if (k < 0) k = 0; else if (k > LAST) k = LAST;
      frame32[i] = !wOld[i] && !wNew[i] ? LUT[k * NC + c00[i]] : pixelColor(i, k);
    }
    pctx.putImageData(frame, 0, 0); drawSeams(); state.lastStep = gstep;
    if (el('view').value === 'scene') composeScene(); else if (el('view').value === '3d') Scene3D.touch(); else blit();
  }
  // 所选像素自己的波形进度
  const local = Math.min(LAST, Math.max(0, gstep - dly[sel.y * W + sel.x])), lt = local * DT;
  drawXsec(gstep, changed || state.dirty);     // 逐粒子模拟跟着整屏时间往前算
  if (el('view').value === 'patch') drawPatch(gstep);
  if (changed || state.dirty) { drawWave(local); state.dirty = false; }
  const k = timeScale(), done = state.t >= T_TOTAL;
  const ph = PHASES.find(p => lt < p.end);
  el('phase').textContent = done ? tr('Idle', '静止') : tr('Selected pixel: ', '所选像素：') + (local === 0 ? tr('waiting', '等待') : ph ? nm(ph.name) : tr('done', '已完成'));
  el('clock').textContent = (state.t * k).toFixed(1) + ' / ' + (T_TOTAL * k).toFixed(1) + tr(' s', ' 秒');
  el('head').style.left = (lt / T_END * 100) + '%';
  if (document.activeElement !== el('scrub')) el('scrub').value = state.t / T_TOTAL;
  el('play').textContent = state.playing ? tr('Pause', '暂停') : tr('Play', '播放');
}
// 波形时间 1 秒对应现实多少秒：温度补偿会把波形拉长
const timeScale = () => env.stretch;
function tick(now) {
  if (state.playing) {
    const dt = Math.min(0.1, (now - state.lastNow) / 1000);
    state.t += dt * (+el('speed').value) / timeScale();
    if (state.t >= T_TOTAL) { state.t = T_TOTAL; state.playing = false; }
  }
  state.lastNow = now; render();
  if (el('view').value === '3d' && window.Scene3D) Scene3D.frame();
  requestAnimationFrame(tick);
}

// 时间轴色条和图例（随波形方案变化）
function buildBar() {
  el('bar').querySelectorAll('i').forEach(n => n.remove()); el('legend').textContent = '';
  let prev = 0;
  PHASES.forEach(p => {
    const i = document.createElement('i'); i.style.width = ((p.end - prev) / T_END * 100) + '%'; i.style.background = p.color;
    el('bar').insertBefore(i, el('head')); prev = p.end;
    const s = document.createElement('span'); s.style.setProperty('--c', p.color); s.textContent = nm(p.name); el('legend').appendChild(s);
  });
}
const MODES = { flash: ['full', 'flash'], cloud: ['full', 'cloud'], clock: ['full', 'clock'], fastc: ['fastc', 'flash'], by: ['by', 'flash'] };
function setMode(replay) {
  buildDelay(MODES[el('mode').value][1]);
  prof = null; applyTransition();
  state.t = replay ? 0 : T_TOTAL; state.playing = replay;
}

el('play').onclick = () => {
  if (state.t >= T_TOTAL) state.t = 0;
  state.playing = !state.playing;
};
el('replay').onclick = () => { state.t = 0; state.playing = true; };
el('scrub').oninput = e => { state.playing = false; state.t = +e.target.value * T_TOTAL; };
// 分段按钮：点哪个选哪个，el(id).value 读当前值
function seg(id, onchange, initial) {
  const box = el(id), bs = [...box.querySelectorAll('button')];
  const set = v => { box.value = v; bs.forEach(b => { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', b.dataset.v === v); }); };
  bs.forEach(b => { b.onclick = () => { set(b.dataset.v); if (onchange) onchange(); }; });
  if (bs.length) set(initial || bs[0].dataset.v);   // 没有按钮的组（比如没有 3D 场景的页面）留空
}
seg('mode');                                   // 刷新方式只影响下一次换图
langHooks.push(() => {                          // 换语言：缩略图提示、图例、温度说明重写，画面上的文字下一帧更新
  btns.forEach(b => b && titleButton(b));
  buildBar(); if (typeof env !== 'undefined' && env.stretch) envText();
  waveKey = ''; state.dirty = true; state.lastStep = -1;
  if (window.Scene3D) Scene3D.setLanguage();
});
// ---------- 真实场景：把模拟屏按透视贴到照片里的海报位置，并按现场灯光着色 ----------
const scene = { ready: false };
function initScene(img) {
  const S = window.SCENE, sw = S.w, sh = S.h;
  const buf = document.createElement('canvas'); buf.width = sw; buf.height = sh;
  const bctx = buf.getContext('2d'); bctx.drawImage(img, 0, 0, sw, sh);
  // 原来固定海报的透明夹子不需要了：露在屏幕外面的部分用周围的背景补上
  {
    const im = bctx.getImageData(0, 0, sw, sh), d = im.data, at = (x, y) => (y * sw + x) * 4;
    for (const [x0, y0, x1, y1, mode] of (S.erase || [])) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const edge = Math.min(1, Math.min(x - x0, x1 - x, y - y0, y1 - y) / 5 + .2), o = at(x, y);
      for (let c = 0; c < 3; c++) {
        let v;
        if (mode === 'h') { const t = (x - x0) / (x1 - x0); v = d[at(x0 - 3, y) + c] * (1 - t) + d[at(x1 + 3, y) + c] * t; }   // 左右两侧的颜色横向过渡
        else v = d[at(x, y1 + 2 + (y1 - y)) + c];                                                                          // 把下方的画面镜像上来（保留立杆）
        d[o + c] = d[o + c] * (1 - edge) + v * edge;
      }
    }
    bctx.putImageData(im, 0, 0);
  }
  // 屏幕有厚度：在背景上投一层柔和的影子
  bctx.save(); bctx.filter = 'blur(14px)'; bctx.globalAlpha = .34; bctx.fillStyle = '#000';
  bctx.beginPath(); S.quad.forEach(([x, y], k) => k ? bctx.lineTo(x + 9, y + 14) : bctx.moveTo(x + 9, y + 14)); bctx.closePath(); bctx.fill(); bctx.restore();
  const out = bctx.getImageData(0, 0, sw, sh), out32 = new Uint32Array(out.data.buffer), bg32 = out32.slice();
  // 屏幕表面会淡淡地映出周围环境：取一份很模糊的背景备用
  const small = document.createElement('canvas'); small.width = sw / 25 | 0; small.height = sh / 25 | 0;
  small.getContext('2d').drawImage(buf, 0, 0, small.width, small.height);
  const blurC = document.createElement('canvas'); blurC.width = sw; blurC.height = sh;
  const blurCtx = blurC.getContext('2d'); blurCtx.imageSmoothingQuality = 'high'; blurCtx.drawImage(small, 0, 0, sw, sh);
  const blur32 = new Uint32Array(blurCtx.getImageData(0, 0, sw, sh).data.buffer);
  // 单位正方形 → 海报四边形的透视变换，再求逆（照片像素 → 屏幕上的位置）
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = S.quad;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
  const m = [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
  const inv = [m[4]*m[8] - m[5]*m[7], m[2]*m[7] - m[1]*m[8], m[1]*m[5] - m[2]*m[4],
               m[5]*m[6] - m[3]*m[8], m[0]*m[8] - m[2]*m[6], m[2]*m[3] - m[0]*m[5],
               m[3]*m[7] - m[4]*m[6], m[1]*m[6] - m[0]*m[7], m[0]*m[4] - m[1]*m[3]];
  const uv = (px, py) => { const wq = inv[6] * px + inv[7] * py + inv[8]; return [(inv[0] * px + inv[1] * py + inv[2]) / wq, (inv[3] * px + inv[4] * py + inv[5]) / wq]; };
  const xs = S.quad.map(p => p[0]), ys = S.quad.map(p => p[1]);
  const bx0 = Math.floor(Math.min(...xs)) - 1, bx1 = Math.ceil(Math.max(...xs)) + 1, by0 = Math.floor(Math.min(...ys)) - 1, by1 = Math.ceil(Math.max(...ys)) + 1;
  const dest = [], src = [], fx = [], fy = [], cov = [], bez = [], lite = [], bzl = [], BEZEL = 0.022;      // 屏幕四周的深色金属边框
  const SS = 6, inScreen = (u, v) => u >= BEZEL && u <= 1 - BEZEL && v >= BEZEL && v <= 1 - BEZEL;
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
    // 每个照片像素取 6×6 个子采样：数出有多少落在画框内、其中多少落在黑边框上，用来把外沿和内沿都抹平
    let inside = 0, onBezel = 0;
    for (let a = 0; a < SS; a++) for (let b = 0; b < SS; b++) {
      const [u, v] = uv(x + (a + .5) / SS, y + (b + .5) / SS);
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      inside++; if (!inScreen(u, v)) onBezel++;
    }
    if (!inside) continue;
    const [u, v] = uv(x + .5, y + .5);
    const su = Math.max(0, Math.min(W - 1.001, (u - BEZEL) / (1 - 2 * BEZEL) * W - .5)), sv = Math.max(0, Math.min(H - 1.001, (v - BEZEL) / (1 - 2 * BEZEL) * H - .5));
    const ix = Math.floor(su), iy = Math.floor(sv);
    dest.push(y * sw + x); cov.push(Math.round(inside / (SS * SS) * 255)); bez.push(Math.round(onBezel / inside * 255));
    const uc = Math.max(0, Math.min(1, u)), vc = Math.max(0, Math.min(1, v));
    lite.push((.96 + .07 * vc) * (1.04 - .09 * uc));          // 下半部分略亮、靠窗一侧略亮，和照片里的海报一致
    bzl.push(Math.round(46 + 26 * Math.max(0, 1 - vc * 14) + 12 * Math.max(0, 1 - uc * 14)));   // 边框：上沿和左沿带一点受光的亮边
    src.push(iy * W + ix); fx.push(Math.round((su - ix) * 255)); fy.push(Math.round((sv - iy) * 255));
  }
  let seed = 4321; const grain = Int8Array.from(dest, () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed >>> 24) % 7 - 3; });   // 相机噪点，和照片其余部分一致
  Object.assign(scene, { ready: true, buf, bctx, out, out32, bg32, dest: Int32Array.from(dest), src: Int32Array.from(src), fx: Uint8Array.from(fx), fy: Uint8Array.from(fy),
    cov: Uint8Array.from(cov), bez: Uint8Array.from(bez), bzl: Uint8Array.from(bzl), lite: Float32Array.from(lite), grain, blur32,
    wr: S.white[0] / 255, wg: S.white[1] / 255, wb: S.white[2] / 255 });
}
// 站在照片这个距离看，眼睛分辨不出单个抖动点。贴进场景前先把相邻像素混匀，否则会变成噪点
const soft = document.createElement('canvas'); soft.width = W; soft.height = H;
const softCtx = soft.getContext('2d', { willReadFrequently: true });
function composeScene() {
  if (!scene.ready) return;
  const { dest, src, fx, fy, cov, bez, bzl, lite, grain, blur32, out32, bg32, wr, wg, wb } = scene;
  softCtx.filter = 'blur(1.5px)'; softCtx.drawImage(panel, 0, 0);
  const s32 = new Uint32Array(softCtx.getImageData(0, 0, W, H).data.buffer);
  for (let j = 0; j < dest.length; j++) {
    let r, g, b; const i = src[j], z = bez[j];
    const zc = bzl[j];
    if (z === 255) { r = zc; g = zc; b = zc + 3; }  // 完全在边框上
    else {                                          // 双线性取样
      const a = fx[j], c = fy[j], p00 = s32[i], p10 = s32[i + 1], p01 = s32[i + W], p11 = s32[i + W + 1];
      const w00 = (255 - a) * (255 - c), w10 = a * (255 - c), w01 = (255 - a) * c, w11 = a * c;
      r = ((p00 & 255) * w00 + (p10 & 255) * w10 + (p01 & 255) * w01 + (p11 & 255) * w11) / 65025;
      g = ((p00 >> 8 & 255) * w00 + (p10 >> 8 & 255) * w10 + (p01 >> 8 & 255) * w01 + (p11 >> 8 & 255) * w11) / 65025;
      b = ((p00 >> 16 & 255) * w00 + (p10 >> 16 & 255) * w10 + (p01 >> 16 & 255) * w01 + (p11 >> 16 & 255) * w11) / 65025;
      // 电子纸的白只有纸张白的一半多亮，黑也不是纯黑：整体压暗、略抬黑位
      r = 10 + r * .80; g = 10 + g * .80; b = 11 + b * .80;
      if (z) { const t = z / 255; r += (zc - r) * t; g += (zc - g) * t; b += (zc + 3 - b) * t; }   // 边框内沿：按占比混合
    }
    const l = lite[j];                              // 屏幕反射的是现场的光：颜色乘上纸白在这里的颜色
    r *= l * wr; g *= l * wg; b *= l * wb;
    const e = blur32[dest[j]], n = grain[j];        // 哑光表面淡淡映出环境，再加上相机噪点
    r = r * .95 + (e & 255) * .06 + n; g = g * .95 + (e >> 8 & 255) * .06 + n; b = b * .95 + (e >> 16 & 255) * .06 + n;
    const k = cov[j];
    if (k < 255) { const q = bg32[dest[j]], t = k / 255; r = r * t + (q & 255) * (1 - t); g = g * t + (q >> 8 & 255) * (1 - t); b = b * t + (q >> 16 & 255) * (1 - t); }
    out32[dest[j]] = (255 << 24) | (Math.max(0, Math.min(255, b)) << 16) | (Math.max(0, Math.min(255, g)) << 8) | Math.max(0, Math.min(255, r));
  }
  scene.bctx.putImageData(scene.out, 0, 0);
  const c = el('scene'), dpr = window.devicePixelRatio || 1, sctx = c.getContext('2d');
  const w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(scene.buf, 0, 0, w, h);
}

// 显示：只看模拟图，或者原图和模拟图两个画框并排，或者放进真实场景
function showView() {
  el('stage').classList.toggle('two', el('view').value === 'both');
  el('stage').classList.toggle('scene', el('view').value === 'scene');
  el('stage').classList.toggle('patch', el('view').value === 'patch');
  const is3d = el('view').value === '3d';
  el('stage').classList.toggle('three', is3d); el('light').hidden = !is3d || D.scenes.length < 2;   // 只有一个场景时不用选
  if (is3d && window.Scene3D) { if (!Scene3D.state.ready) Scene3D.setLight(el('light').value); Scene3D.show(el('three'), panel); }
  if (el('view').value === 'both' && images[state.to]) { const oc = el('orig'); if (oc.width !== W) { oc.width = W; oc.height = H; } const og = oc.getContext('2d'); og.clearRect(0, 0, W, H); images[state.to].draw(og, W, H); }
  placeMark();
}
seg('view', showView);
seg('speed', null, '1');
seg('light', () => { if (window.Scene3D) Scene3D.setLight(el('light').value); });
seg('ncol');                                   // 基色数量也只影响下一次换图
function envChanged() {
  env.temp = +el('temp').value; env.comp = el('comp').checked;
  build(); T_TOTAL = T_END + maxDly * DT; state.lastStep = -1; state.dirty = true; waveKey = '';
  el('tempv').textContent = env.temp + ' °C';
  envText();
}
const envText = () => { el('compv').textContent = env.comp ? tr('Waveform ×', '波形时长 ×') + env.stretch.toFixed(2) : tr('Off: waveform ignores temperature', '关闭：波形不随温度变'); };
el('temp').oninput = envChanged; el('comp').onchange = envChanged;

// 先放真实照片，再放测试图
window.addEventListener('load', async function init() {
  for (const p of (window.PHOTOS || [])) {
    try { const en = p.en || p.label, title = p.cat === 'art' ? { en: en + ' · ' + (p.authorEn || p.author), zh: p.label + ' · ' + p.author }
      : { en: en + ' · Photo: ' + p.author, zh: p.label + ' · 摄影 ' + p.author };
    addImage(coverOf(await loadImage(p.src)), title, p.cat || 'photo'); } catch (e) { console.warn('示例照片加载失败', e); }
  }
  const FONT = '"PingFang SC", "Helvetica Neue", Arial, sans-serif';
  const txt = (g, s, x, y, px, col, weight = 700, align = 'left') => { g.font = `${weight} ${px}px ${FONT}`; g.fillStyle = col; g.textAlign = align; g.fillText(s, x, y); g.textAlign = 'left'; };
  // 广告和难点图按 600×800 设计。屏幕比 3:4 矮时（磁浮机柜是 600×675），上面的元素不动、下面的贴着底边，中间的一组收紧。
  // f：0 是 3:4 屏（和原设计一模一样），1 是 600×675 的屏；bt(y) 把原设计里贴底的 y 换到这块屏上
  const f = Math.max(0, Math.min(1, (800 - LH) / 125)), mix = (a, b) => a + (b - a) * f, bt = y => y - 800 + LH;
  const ADS = [
    [{ en: 'Sale poster: big areas of red, yellow, black (six-color strengths)', zh: '促销海报：大面积红、黄、黑（六色屏的强项）' }, g => {
      g.fillStyle = '#c8201c'; g.fillRect(0, 0, LW, LH);
      g.fillStyle = '#f2cf1d'; g.beginPath(); g.moveTo(0, mix(520, 440)); g.lineTo(LW, mix(400, 385)); g.lineTo(LW, LH); g.lineTo(0, LH); g.fill();
      txt(g, '年中大促', 40, 120, 64, '#fff'); txt(g, 'MID-YEAR SALE', 42, 170, 30, '#f2cf1d', 600);
      g.save(); g.translate(30, mix(420, 380)); g.scale(mix(1, .85), mix(1, .85)); g.translate(-30, -420);   // “50% OFF”一组
      txt(g, '50', 30, 420, 300, '#fff', 800); txt(g, '%', 400, 330, 130, '#fff', 800); txt(g, 'OFF', 400, 420, 80, '#f2cf1d', 800);
      g.restore();
      txt(g, '全场五折起', 40, bt(620), 62, '#1a1a1a'); txt(g, '6 月 1 日 – 6 月 18 日', 42, bt(680), 32, '#1a1a1a', 500);
      g.fillStyle = '#1a1a1a'; g.fillRect(40, bt(716), 300, 54); txt(g, '进店选购 →', 60, bt(754), 30, '#f2cf1d');
    }],
    [{ en: 'Drinks poster: orange gradients and warm tones', zh: '饮品海报：橙色渐变和暖色调' }, g => {
      const bg = g.createLinearGradient(0, 0, 0, LH); bg.addColorStop(0, '#ffe08a'); bg.addColorStop(.6, '#ff9d3c'); bg.addColorStop(1, '#f2603c');
      g.fillStyle = bg; g.fillRect(0, 0, LW, LH);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(470, mix(250, 225), 190, 0, 7); g.fill();
      g.save(); g.translate(430, mix(190, 160)); g.scale(mix(1, .855), mix(1, .855)); g.translate(-430, -190);   // 杯子、吸管和橙片一组
      g.fillStyle = '#fff7e6'; g.beginPath(); g.moveTo(330, 300); g.lineTo(530, 300); g.lineTo(500, 640); g.lineTo(360, 640); g.fill();   // 杯子
      const drink = g.createLinearGradient(0, 360, 0, 640); drink.addColorStop(0, '#ffb347'); drink.addColorStop(1, '#e8552d');
      g.fillStyle = drink; g.beginPath(); g.moveTo(336, 360); g.lineTo(524, 360); g.lineTo(500, 640); g.lineTo(360, 640); g.fill();
      g.fillStyle = '#f6f1d0'; [[390, 430], [460, 470], [420, 540]].forEach(([x, y]) => g.fillRect(x, y, 46, 46));
      g.strokeStyle = '#2f7a4a'; g.lineWidth = 12; g.beginPath(); g.moveTo(470, 380); g.lineTo(540, 190); g.stroke();
      g.fillStyle = '#f2cf1d'; g.beginPath(); g.arc(330, 310, 54, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke();
      g.restore();
      txt(g, '夏日', 40, 130, 96, '#7a2a12', 800); txt(g, '特饮', 40, 230, 96, '#7a2a12', 800);
      txt(g, '鲜橙冰茶', 40, 300, 34, '#7a2a12', 600);
      g.fillStyle = '#7a2a12'; g.fillRect(0, bt(690), LW, 110); txt(g, '第二杯半价', 40, bt(760), 54, '#ffe08a');
      txt(g, '每日 14–17 点', 560, bt(756), 26, '#fff', 500, 'right');
    }],
    [{ en: 'Travel poster: cyan sea and pink-purple sunset (out-of-gamut colors)', zh: '旅行海报：青色海面和粉紫晚霞（色域外的颜色）' }, g => {
      const hz = mix(470, 400);                                                  // 海平线
      const sky = g.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, '#6a5acd'); sky.addColorStop(.5, '#ff7eb6'); sky.addColorStop(1, '#ffd1a1');
      g.fillStyle = sky; g.fillRect(0, 0, LW, hz);
      g.fillStyle = '#fff2c9'; g.beginPath(); g.arc(300, hz - 30, 80, 0, 7); g.fill();
      const sea = g.createLinearGradient(0, hz, 0, LH); sea.addColorStop(0, '#19c3d6'); sea.addColorStop(1, '#0a6c9c');
      g.fillStyle = sea; g.fillRect(0, hz, LW, LH - hz);
      g.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < Math.round(mix(7, 5)); k++) g.fillRect(220 - k * 14, hz + 20 + k * 22, 160 + k * 28, 5);
      g.fillStyle = '#12303f'; g.beginPath(); g.moveTo(0, hz); g.lineTo(150, hz - 90); g.lineTo(260, hz); g.fill();
      g.fillStyle = '#f4e3c1'; g.beginPath(); g.moveTo(0, LH); g.quadraticCurveTo(300, LH - 160, LW, LH - 60); g.lineTo(LW, LH); g.fill();
      txt(g, '周末', 40, 120, 86, '#fff', 800); txt(g, '去海边', 40, 215, 86, '#fff', 800);
      txt(g, 'WEEKEND BY THE SEA', 42, 262, 26, '#fff', 600);
      txt(g, '往返机票 + 两晚住宿', 40, bt(760), 30, '#12303f', 700); txt(g, '¥1,299 起', 560, bt(762), 40, '#c8201c', 800, 'right');
    }],
    [{ en: 'Price list: small text and thin lines (is the text legible?)', zh: '价目表：小字和细线（看文字是否清楚）' }, g => {
      g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, LW, LH); g.fillStyle = '#1f3d8f'; g.fillRect(0, 0, LW, 170);
      txt(g, '10 分钟快剪', 40, 90, 60, '#fff', 800); txt(g, '免预约 · 即到即剪', 42, 138, 28, '#f2cf1d', 600);
      const rows = [['成人剪发', '¥35'], ['学生剪发', '¥30'], ['长者（60 岁以上）', '¥25'], ['儿童（12 岁以下）', '¥25'], ['刘海修剪', '¥10'], ['洗发', '¥15']];
      rows.forEach(([a, b], k) => { const y = mix(250, 232) + k * mix(72, 56); txt(g, a, 40, y, 34, '#1a1a1a', 600); txt(g, b, 560, y, 38, '#c8201c', 800, 'right'); g.fillStyle = '#b9b6ad'; g.fillRect(40, y + 22, 520, 2); });
      txt(g, '营业时间：每天 10:00 – 21:30，最后入场 21:00', 40, bt(710), 21, '#444', 500);
      txt(g, '请先在售票机购票，凭票按号码等候。本店不设洗头服务以外的附加项目。', 40, bt(744), 15, '#666', 400);
      txt(g, '价格含税，如有调整以店内公告为准。', 40, bt(768), 13, '#666', 400);
    }],
  ];
  ADS.forEach(([name, draw]) => {
    addImage(logicalOf(draw), name, 'ad');
  });
  if (window.SCENE && D.views.includes('scene')) loadImage(window.SCENE.src).then(img => { initScene(img); state.lastStep = -1; });
  const HARD = [
    [{ en: 'Out-of-gamut colors: cyan, magenta, purple, pink, sky blue, orange, lime, mint', zh: '色域外的颜色：青、品红、紫、粉、天蓝、橙、青柠、薄荷' }, g => {
      const cols = ['#00c8d7', '#e6007e', '#8a2be2', '#ff9ec4', '#6ec6ff', '#ff8a00', '#b4f000', '#7fe0c0'], rh = LH / 4;
      cols.forEach((c, k) => {
        const x = (k % 2) * 300, y = (k >> 1) * rh;
        const gr = g.createLinearGradient(x, 0, x + 300, 0); gr.addColorStop(0, c); gr.addColorStop(1, '#ffffff');
        g.fillStyle = c; g.fillRect(x, y, 300, rh * .55); g.fillStyle = gr; g.fillRect(x, y + rh * .55, 300, rh * .45);
      });
    }],
    [{ en: 'Soft gradients: sky, skin, gray (look for grain and banding)', zh: '柔和渐变：天空、肤色、灰阶（看颗粒和断层）' }, g => {
      const bands = [['#9fd0ff', '#fde8d8'], ['#f6c7a8', '#c98f6f'], ['#e8e8e8', '#8c8c8c'], ['#ffd9ec', '#c9e7ff']];
      bands.forEach(([a, b], k) => {
        const gr = g.createLinearGradient(0, 0, LW, 0); gr.addColorStop(0, a); gr.addColorStop(1, b);
        g.fillStyle = gr; g.fillRect(0, k * LH / 4, LW, LH / 4);
      });
    }],
  ];
  HARD.forEach(([name, draw]) => {
    addImage(logicalOf(draw), name, 'hard');
  });
  const names = [{ en: 'Vertical color bars (with the horizontal bars, covers all 36 old→new color pairs)', zh: '竖色带（配合横色带可覆盖 36 种旧色→新色）' }, { en: 'Horizontal color bars', zh: '横色带' }, { en: 'Text and thin lines', zh: '文字与细线' }, { en: 'Plain white (look for ghosting)', zh: '纯白（看残影）' }, { en: 'Gray and hue gradients', zh: '灰阶与色相渐变' }];
  SAMPLES.forEach((draw, k) => {
    addImage(logicalOf(draw), names[k], 'test', draw.name !== 'gray');
  });
  curA.set(getIdx(0, 6)); curB.set(curA); fromA = curA.slice(); fromB = curB.slice(); state.to = 0; setMode(false); placeMark(); envChanged();
  requestAnimationFrame(tick);
});
