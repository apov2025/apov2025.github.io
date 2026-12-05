// 3D 场景：把 Spectra 广告屏放进真实场所里。
// - 两种场景：实拍的 360° 室内全景（商场中庭、咖啡馆，来自 Poly Haven，CC0），以及按实拍视频程序建模的真实部署现场
//   （浦东机场磁浮站，见 rooms3d.js）。
// - 全景场景：镜头固定在全景的拍摄点上只转不移，所以背景始终是照片原样；光照和反光来自同一张全景的 HDR 版本（真实的亮度比例）。
// - 建模场景：镜头同样固定，光照和反光是从建好的房间里算出来的（房间里的灯是发光面，渲染两三遍得到一次反弹的环境光），
//   抛光地面用平面反射映出设备的倒影。
// - 屏幕是反光的哑光面，不是发光体：环境暗，屏幕就暗，这和电子纸一致。
// - 每个场景配自己的设备：全景场景是立杆海报架（海报立牌页），磁浮站是 SMT 落地机柜（磁浮机柜页）。设备第一次用到时才建。
// 用法：Scene3D.setLight(name)（先选场景）；Scene3D.show(canvas, panelCanvas)；Scene3D.touch()；Scene3D.frame()。
(function () {
  'use strict';
  const S = { ready: false, dirty: true, env: null, msgKey: '' };
  const BASE = document.currentScript ? new URL('.', document.currentScript.src).href : '';   // 全景素材相对本文件找，页面放在子文件夹里也能用
  // 提示文字跟着页面语言走（index.html 里的 tr）；单独打开时退回中文
  const tr = (en, zh) => (window.tr ? window.tr(en, zh) : zh);
  const MSG = {
    loading: () => tr('Loading the panorama…', '正在加载实拍全景…'),
    failed: () => tr('The panorama did not load. The 3D scene needs the page served from a local server (http://localhost:8765); browsers block these files when the page is opened by double-clicking.',
      '全景没有加载出来。3D 场景需要通过本地服务器打开页面（http://localhost:8765），直接双击文件时浏览器不允许读取这些素材。'),
  };
  // 按钮上的名字在 app.js 的 SCENES 里。room：程序建模的场景（rooms3d.js 里的构建函数名）；device：用哪台设备；turn：屏幕默认转过的角度
  const ENVS = {
    royal:  { device: 'pole', jpg: 'env/royal_esplanade.jpg', hdr: 'env/royal_esplanade.hdr', capH: 1.6, radius: 11, yaw: 0.95, dist: 3.2, fov: 50, pitch: 0.45, turn: 0.35, exposure: 0.9 },
    cafe:   { device: 'pole', jpg: 'env/comfy_cafe.jpg',      hdr: 'env/comfy_cafe.hdr',      capH: 1.5, radius: 5,  yaw: 0.4,  dist: 2.4, fov: 40, pitch: 0.15, turn: 0.35, exposure: 1.0 },
    maglev: { device: 'kiosk', room: 'maglev', capH: 1.6, yaw: 0, dist: 3.0, fov: 50, pitch: 0.05, turn: 0.45, exposure: 1.0 },
  };

  // ---------- Radiance .hdr（RGBE，行程编码）解码 ----------
  function parseHDR(buf) {
    const b = new Uint8Array(buf); let p = 0, line = '';
    const readLine = () => { let s = ''; while (p < b.length && b[p] !== 10) s += String.fromCharCode(b[p++]); p++; return s; };
    if (!/^#\?(RADIANCE|RGBE)/.test(readLine())) throw new Error('不是 .hdr 文件');
    while ((line = readLine()) !== '') { /* 跳过文件头 */ }
    const m = readLine().match(/-Y (\d+) \+X (\d+)/); if (!m) throw new Error('.hdr 分辨率行无法识别');
    const h = +m[1], w = +m[2], out = new Float32Array(w * h * 4), scan = new Uint8Array(w * 4);
    for (let y = 0; y < h; y++) {
      if (b[p] !== 2 || b[p + 1] !== 2) throw new Error('只支持行程编码的 .hdr');
      p += 4;
      for (let c = 0; c < 4; c++) {
        let x = 0;
        while (x < w) {
          let n = b[p++];
          if (n > 128) { n -= 128; const v = b[p++]; while (n--) scan[c * w + x++] = v; }
          else while (n--) scan[c * w + x++] = b[p++];
        }
      }
      const row = (h - 1 - y) * w * 4;              // 文件从上到下存，贴图从下到上放
      for (let x = 0; x < w; x++) {
        const e = scan[3 * w + x], f = e ? Math.pow(2, e - 136) : 0;
        out[row + x * 4] = scan[x] * f; out[row + x * 4 + 1] = scan[w + x] * f; out[row + x * 4 + 2] = scan[2 * w + x] * f; out[row + x * 4 + 3] = 1;
      }
    }
    return { w, h, data: out };
  }
  // 找出全景里最亮的一片区域：当作主光源的方向和颜色，用来投影子
  function keyLight(hdr) {
    const { w, h, data } = hdr, B = 16; let best = -1, bx = 0, by = 0, col = [1, 1, 1];
    for (let y = Math.floor(h * 0.5); y < h - B; y += B) for (let x = 0; x < w; x += B) {      // 只看地平线以上
      let r = 0, g = 0, bl = 0;
      for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const o = ((y + j) * w + x + i) * 4; r += data[o]; g += data[o + 1]; bl += data[o + 2]; }
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * bl) * Math.cos(((y + B / 2) / h - 0.5) * Math.PI);
      if (lum > best) { best = lum; bx = x + B / 2; by = y + B / 2; const mx = Math.max(r, g, bl) || 1; col = [r / mx, g / mx, bl / mx]; }
    }
    const lon = (bx / w - 0.5) * 2 * Math.PI, lat = (by / h - 0.5) * Math.PI;
    return { dir: [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)], col };
  }

  function build(canvas, panelCanvas) {
    const T = window.THREE;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.physicallyCorrectLights = true;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 1, 0.05, 500);
    const pmrem = new T.PMREMGenerator(renderer);

    // 背景：全景投到地面圆盘和远处球面上
    const backMat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      uniforms: { map: { value: null }, capH: { value: 1.6 }, radius: { value: 10 } },
      vertexShader: 'varying vec3 vWorld; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader: `
        uniform sampler2D map; uniform float capH; uniform float radius; varying vec3 vWorld;
        void main() {
          vec3 d = normalize(vWorld - cameraPosition), C = vec3(0.0, capH, 0.0);      // C 是拍摄全景时相机的位置
          float Rs = sqrt(radius * radius + capH * capH);
          vec3 oc = cameraPosition - C; float b = dot(oc, d), c = dot(oc, oc) - Rs * Rs;
          float ts = -b + sqrt(max(0.0, b * b - c));
          vec3 hit = cameraPosition + ts * d;                                           // 默认打在远处的球面上
          if (d.y < -1e-4) { float tg = -cameraPosition.y / d.y; vec3 g = cameraPosition + tg * d; if (tg < ts && length(g.xz) < radius) hit = g; }   // 先碰到地面
          vec3 e = normalize(hit - C);
          vec2 uv = vec2(atan(e.z, e.x) * 0.15915494 + 0.5, asin(clamp(e.y, -1.0, 1.0)) * 0.31830989 + 0.5);
          gl_FragColor = vec4(texture2D(map, uv).rgb, 1.0);
        }`,
    });
    const back = new T.Mesh(new T.SphereGeometry(200, 48, 32), backMat); back.renderOrder = -1; scene.add(back);

    const std = (o) => new T.MeshStandardMaterial(o);
    const add = (geo, mat, x, y, z, opt = {}) => {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z);
      m.castShadow = opt.cast !== false; m.receiveShadow = opt.receive !== false;
      if (opt.rx) m.rotation.x = opt.rx;
      (opt.parent || scene).add(m); return m;
    };

    // 地面上的影子：一块只显示阴影的透明地面（全景场景用；建模场景的地面自己接收阴影），加上底座下方的接触阴影。
    // floorG 跟着屏幕的落脚点移动、跟着转身转向，但不随屏幕转动；磁浮站的隔离带也挂在这里
    const floorG = new T.Group(); scene.add(floorG);
    const shadowDisc = add(new T.CircleGeometry(4, 64), new T.ShadowMaterial({ opacity: 0.38 }), 0, 0.002, 0, { rx: -Math.PI / 2, cast: false, parent: floorG });
    const blob = document.createElement('canvas'); blob.width = blob.height = 256;
    { const g = blob.getContext('2d'), gr = g.createRadialGradient(128, 128, 20, 128, 128, 128); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
    const blobMesh = add(new T.PlaneGeometry(0.95, 0.95), new T.MeshBasicMaterial({ map: new T.CanvasTexture(blob), transparent: true, depthWrite: false, toneMapped: false }), 0, 0.004, 0, { rx: -Math.PI / 2, cast: false, receive: false, parent: floorG });

    // ---------- 程序生成的表面纹理 ----------
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    function canvasTex(w, h, paint, repeat) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
      const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; if (repeat) t.repeat.set(repeat[0], repeat[1]); t.anisotropy = 8; return t;
    }
    // 拉丝金属：沿一个方向的细密划痕（同时用作粗糙度和凹凸）
    const brushed = (rep) => canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 2600; k++) { const v = 90 + rnd() * 110 | 0; g.strokeStyle = `rgba(${v},${v},${v},${0.10 + rnd() * 0.25})`; g.lineWidth = 0.5 + rnd(); const y = rnd() * h, x = rnd() * w, len = 60 + rnd() * 360; g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (rnd() - .5) * 1.5); g.stroke(); }
    }, rep);
    // 阳极氧化 / 喷砂表面：细颗粒
    const grainy = (rep) => canvasTex(256, 256, (g, w, h) => {
      const im = g.createImageData(w, h); for (let k = 0; k < w * h; k++) { const v = 118 + rnd() * 40 | 0; im.data[k * 4] = im.data[k * 4 + 1] = im.data[k * 4 + 2] = v; im.data[k * 4 + 3] = 255; } g.putImageData(im, 0, 0);
    }, rep);
    // 背板：散热格栅和接缝
    const backTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3a3a3a'; for (let k = 0; k < 14; k++) g.fillRect(150, 60 + k * 11, 212, 4);     // 格栅
      g.strokeStyle = '#555'; g.lineWidth = 2; g.strokeRect(20, 20, w - 40, h - 40);                    // 接缝
    });

    const steel = new T.MeshStandardMaterial({ color: 0xc4c7cb, metalness: 1, roughness: 0.42, roughnessMap: brushed([1, 6]), bumpMap: brushed([1, 6]), bumpScale: 0.0005 });
    const steelDark = new T.MeshStandardMaterial({ color: 0x3a3c40, metalness: 0.9, roughness: 0.5, roughnessMap: brushed([3, 3]), bumpMap: brushed([3, 3]), bumpScale: 0.0004 });
    const anod = new T.MeshStandardMaterial({ color: 0x17181a, metalness: 0.8, roughness: 0.55, roughnessMap: grainy([6, 8]), bumpMap: grainy([40, 54]), bumpScale: 0.00015 });
    const plastic = new T.MeshStandardMaterial({ color: 0x1e1f22, metalness: 0, roughness: 0.75, bumpMap: backTex, bumpScale: 0.002, roughnessMap: grainy([4, 4]) });
    const rubber = std({ color: 0x0d0d0e, roughness: 0.95, metalness: 0 });

    const rrect = (w, h, r) => { const sh = new T.Shape(), x = -w / 2, y = -h / 2;
      sh.moveTo(x + r, y); sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r); sh.lineTo(x + w, y + h - r); sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      sh.lineTo(x + r, y + h); sh.quadraticCurveTo(x, y + h, x, y + h - r); sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y); return sh; };

    const tex = new T.CanvasTexture(panelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.minFilter = T.LinearMipmapLinearFilter; tex.generateMipmaps = true;
    // 屏幕表面：下面是全漫反射的电子纸（反射率比纸低，颜色整体乘 0.66），上面盖一层 AG 防眩玻璃。
    // AG 玻璃和普通玻璃一样反射约 4% 的光，但表面做了细微的磨砂：倒影被散成一团柔和的光晕，既不是镜面，也不至于糊成一片。
    const agBump = grainy([90, 120]);
    const glass = (o) => new T.MeshPhysicalMaterial(Object.assign({ roughness: 1, metalness: 0, envMapIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.34, bumpMap: agBump, bumpScale: 0.00004 }, o));
    const screenMat = glass({ map: tex, color: new T.Color(0.66, 0.66, 0.66) });
    const bezelMat = glass({ color: 0x0b0b0c });

    // 海报屏：带倒角的铝合金边框、AG 玻璃下的屏幕、背后的后盖和安装支架。中心高 y，略微后仰
    function makeSign(parent, y) {
      const sign = new T.Group(); sign.position.set(0, y, 0); sign.rotation.x = -0.05; parent.add(sign);
      const SW = 0.6, SH = 0.8, BZ = 0.013, D = 0.02, P = { parent: sign };
      // 机身：圆角、带倒角的铝合金壳
      const bodyGeo = new T.ExtrudeGeometry(rrect(SW + BZ * 2, SH + BZ * 2, 0.007), { depth: D - 0.003, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 3, curveSegments: 8 });
      add(bodyGeo, anod, 0, 0, -D / 2 + 0.0015, P);
      // 前框：围着玻璃的一圈凸起的窄边
      const ring = rrect(SW + BZ * 2, SH + BZ * 2, 0.007); ring.holes.push(rrect(SW + 0.006, SH + 0.006, 0.002));
      add(new T.ExtrudeGeometry(ring, { depth: 0.002, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 2, curveSegments: 8 }), anod, 0, 0, D / 2, P);
      // 背面：塑料后盖、四颗螺丝、安装板和连接立杆的支架。电子纸只在换图时耗电，用电池即可，不需要走线
      add(new T.BoxGeometry(SW * 0.62, SH * 0.42, 0.016), plastic, 0, -0.1, -D / 2 - 0.008, P);
      [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([a, b]) => { const m = add(new T.CylinderGeometry(0.004, 0.004, 0.002, 12), steel, a * (SW / 2 - 0.02), b * (SH / 2 - 0.02), -D / 2 - 0.001, P); m.rotation.x = Math.PI / 2; });
      add(new T.BoxGeometry(0.11, 0.11, 0.006), steelDark, 0, -0.26, -D / 2 - 0.019, P);                       // 安装板
      add(new T.BoxGeometry(0.06, 0.2, 0.022), steelDark, 0, -0.33, -D / 2 - 0.028, P);                        // 连接立杆的支架
      add(new T.PlaneGeometry(SW + 0.006, SH + 0.006), bezelMat, 0, 0, D / 2 + 0.0004, { parent: sign, cast: false });   // 屏幕四周不显示的黑边
      add(new T.PlaneGeometry(SW, SH), screenMat, 0, 0, D / 2 + 0.0007, { parent: sign, cast: false });
      return sign;
    }

    // 设备都挂在 rig 上，转动 rig 就能决定屏幕朝向哪一边；每个场景只显示自己的那台
    const rig = new T.Group(); scene.add(rig);
    const devices = {};
    // 立杆海报架：配重底座、两节伸缩立杆
    function buildPole() {
      const pole = new T.Group(), R = { parent: pole };
      // 底座：车削出来的圆盘，边缘带倒角，底下一圈橡胶垫
      const basePts = [[0, 0.004], [0.214, 0.004], [0.222, 0.008], [0.222, 0.016], [0.216, 0.022], [0.06, 0.026], [0.045, 0.034], [0.03, 0.06], [0, 0.06]].map(p => new T.Vector2(p[0], p[1]));
      add(new T.LatheGeometry(basePts, 96), steelDark, 0, 0, 0, R);
      add(new T.CylinderGeometry(0.21, 0.21, 0.004, 64), rubber, 0, 0.002, 0, R);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; add(new T.CylinderGeometry(0.007, 0.007, 0.003, 16), steel, Math.cos(a) * 0.1, 0.0255, Math.sin(a) * 0.1, R); }   // 固定螺丝
      // 立杆：下粗上细两节，中间一个锁紧环和旋钮
      const PZ = -0.035;
      add(new T.CylinderGeometry(0.019, 0.019, 0.62, 48), steel, 0, 0.36, PZ, R);
      add(new T.CylinderGeometry(0.0145, 0.0145, 0.62, 48), steel, 0, 0.92, PZ, R);
      add(new T.CylinderGeometry(0.024, 0.024, 0.04, 48), steelDark, 0, 0.67, PZ, R);
      const knob = add(new T.CylinderGeometry(0.011, 0.011, 0.03, 20), rubber, 0.034, 0.67, PZ, R); knob.rotation.z = Math.PI / 2;
      add(new T.SphereGeometry(0.0145, 24, 12), steel, 0, 1.23, PZ, R);                                    // 杆顶封头
      makeSign(pole, 1.47);
      return pole;
    }
    // 接触阴影的大小跟着设备的占地走
    const BLOB = { pole: [1, 1], kiosk: [1.35, 1.0] };

    // 主光源：只用来投影子；全景场景的方向和颜色取自全景里最亮的地方，建模场景按房间里的灯定
    const key = new T.DirectionalLight(0xffffff, 1.2); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 9; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -1, near: 0.5, far: 20 });
    key.target.position.set(0, 0.8, 0); scene.add(key, key.target);

    // ---------- 抛光地面的平面反射 ----------
    // 把镜头沿地面翻到地下，从那里往上看一遍场景（地面本身隐藏），地面着色时按自己的世界坐标去取这张图。
    // 只叠加一层按菲涅耳衰减的倒影，地面原有的漫反射和环境高光不变；取样时散开几个点，倒影略微模糊，像抛光石材。
    const mirror = { rt: new T.WebGLRenderTarget(16, 16, { type: T.HalfFloatType }), cam: new T.PerspectiveCamera(), mtx: new T.Matrix4() };
    function mirrorFloor(mat, k, blur) {
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, { tMirror: { value: mirror.rt.texture }, mirrorMtx: { value: mirror.mtx }, mirrorK: { value: k }, mirrorBlur: { value: blur } });
        sh.vertexShader = 'uniform mat4 mirrorMtx;\nvarying vec4 vMirror;\n' + sh.vertexShader.replace('#include <project_vertex>',
          '#include <project_vertex>\n  vMirror = mirrorMtx * modelMatrix * vec4(transformed, 1.0);');
        sh.fragmentShader = 'uniform sampler2D tMirror;\nuniform float mirrorK;\nuniform float mirrorBlur;\nvarying vec4 vMirror;\n' + sh.fragmentShader.replace('#include <output_fragment>', `
          {
            vec2 mu = vMirror.xy / vMirror.w; float bl = mirrorBlur;
            vec3 rc = texture2D(tMirror, mu).rgb * 0.28
              + (texture2D(tMirror, mu + vec2(bl, bl * 0.5)).rgb + texture2D(tMirror, mu + vec2(-bl, -bl * 0.5)).rgb
              +  texture2D(tMirror, mu + vec2(-bl * 0.5, bl)).rgb + texture2D(tMirror, mu + vec2(bl * 0.5, -bl)).rgb) * 0.18;
            float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
            outgoingLight += rc * (mirrorK + (1.0 - mirrorK) * pow(1.0 - nv, 5.0));
          }
          #include <output_fragment>`);
      };
      mat.needsUpdate = true;
    }
    const look = new T.Vector3();
    function renderMirror(floor) {
      const mc = mirror.cam;
      Object.assign(mc, { fov: camera.fov, aspect: camera.aspect, near: camera.near, far: camera.far }); mc.updateProjectionMatrix();
      mc.position.set(camera.position.x, -camera.position.y, camera.position.z);
      mc.up.set(0, -1, 0); mc.lookAt(look.x, -look.y, look.z); mc.updateMatrixWorld();
      mirror.mtx.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
      floor.visible = false;
      renderer.setRenderTarget(mirror.rt); renderer.render(scene, mc); renderer.setRenderTarget(null);
      floor.visible = true;
    }

    // ---------- 程序建模的场景（rooms3d.js）：首次选中时才构建 ----------
    const C = { T, renderer, canvasTex, rnd, rrect, glass, screenMat, bezelMat, makeSign, mats: { steel, steelDark, anod, rubber, plastic } };
    const rooms = {};
    function getDevice(name) {
      if (!devices[name]) { devices[name] = name === 'pole' ? buildPole() : window.Rooms3D[name](C); rig.add(devices[name]); }
      return devices[name];
    }
    // 环境光：把房间放到一个临时场景里，以屏幕附近为中心渲染成环境贴图。第一遍只有发光的灯，
    // 之后每一遍都用上一遍的结果照亮墙面和地面，三遍后墙、地、天花之间就有了一次多的反弹光。
    function roomEnv(r) {
      const tmp = new T.Scene(); tmp.background = new T.Color(0); tmp.add(r.group);
      r.group.position.set(-r.center[0], -r.center[1], -r.center[2]);
      let rt = null;
      for (let k = 0; k < 3; k++) { const next = pmrem.fromScene(tmp, 0.03, 0.05, 120); if (rt) rt.dispose(); rt = next; tmp.environment = rt.texture; }
      r.group.position.set(0, 0, 0); scene.add(r.group);
      return rt.texture;
    }
    function getRoom(name) {
      if (rooms[name]) return rooms[name];
      const r = window.Rooms3D[name](C);
      r.env = roomEnv(r);
      if (r.follow) floorG.add(r.follow);
      if (r.floor) mirrorFloor(r.floor.material, r.mirrorK, r.mirrorBlur);
      return (rooms[name] = r);
    }

    // 视角。镜头固定在拍摄点上，只转动、不移动：全景场景的背景因此永远是照片原样，不会被拉伸变形。
    // 拖拽 = 转动屏幕（从各个角度看它）；Shift + 拖拽或右键拖拽 = 人原地转身，屏幕跟着换到另一个方向；滚轮 = 变焦。
    const view = { yaw: 0, dist: 2.6, turn: 0.4, pitch: 0, fov: 34, keyDir: [0.3, 0.8, 0.5], capH: 1.6 };
    const pos = new T.Vector3();
    function place() {
      pos.set(Math.sin(view.yaw) * view.dist, 0, Math.cos(view.yaw) * view.dist);       // 屏幕立在拍摄点前方的地面上
      rig.position.copy(pos); floorG.position.copy(pos);
      rig.rotation.y = view.yaw + Math.PI + view.turn;                                    // turn = 0 时正对镜头
      floorG.rotation.y = view.yaw + Math.PI;                                             // 隔离带的开口始终朝着镜头
      camera.position.set(0, view.capH, 0); camera.fov = view.fov; camera.updateProjectionMatrix();
      look.set(pos.x, 1.12 + view.pitch, pos.z); camera.lookAt(look);
      key.position.set(pos.x + view.keyDir[0] * 8, Math.max(2.5, view.keyDir[1] * 8), pos.z + view.keyDir[2] * 8);
      key.target.position.set(pos.x, 0.8, pos.z); key.target.updateMatrixWorld();
      S.dirty = true;
    }
    let drag = null;
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 2 }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      if (drag.pan) view.yaw -= dx * 0.004; else view.turn += dx * 0.008;
      view.pitch = Math.max(-0.7, Math.min(0.9, view.pitch + dy * 0.004));
      place();
    });
    const end = () => { drag = null; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', e => { e.preventDefault(); view.fov = Math.max(12, Math.min(62, view.fov * Math.exp(e.deltaY * 0.001))); place(); }, { passive: false });

    // 加载状态提示
    const msg = document.createElement('div');
    msg.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:13px;color:#888;text-align:center;pointer-events:none;max-width:80%';
    const host = canvas.parentNode.parentNode; host.style.position = 'relative'; host.appendChild(msg);
    S.setMsg = key => { S.msgKey = key; msg.textContent = key ? MSG[key]() : ''; };

    function showDevice(name) {
      getDevice(name);
      for (const k in devices) devices[k].visible = k === name;
      const b = BLOB[name] || BLOB.pole; blobMesh.scale.set(b[0], b[1], 1);
    }
    function showRoom(r) {                       // r = null：回到全景场景
      for (const k in rooms) { rooms[k].group.visible = rooms[k] === r; if (rooms[k].follow) rooms[k].follow.visible = rooms[k] === r; }
      back.visible = shadowDisc.visible = !r; S.room = r;
    }

    const cache = {};
    function loadEnv(name) {
      const e = ENVS[name] || ENVS.royal; S.env = name;
      showDevice(e.device);
      if (e.room) {
        const r = getRoom(e.room);
        showRoom(r); scene.environment = r.env; renderer.toneMappingExposure = e.exposure;
        view.keyDir = r.keyDir; key.color.setRGB(1, 1, 1); key.intensity = r.keyI; place();
        S.setMsg(''); S.loaded = true; S.dirty = true;
        return;
      }
      showRoom(null); S.setMsg('loading');
      const done = (c) => {
        if (S.env !== name) return;
        backMat.uniforms.map.value = c.back; backMat.uniforms.capH.value = e.capH; backMat.uniforms.radius.value = e.radius;
        scene.environment = c.env; renderer.toneMappingExposure = e.exposure;
        view.keyDir = c.key.dir; key.color.setRGB(c.key.col[0], c.key.col[1], c.key.col[2]); key.intensity = 1.2; place();
        S.setMsg(''); S.loaded = true; S.dirty = true;
      };
      if (cache[name]) return done(cache[name]);
      const img = new Promise((ok, fail) => new T.TextureLoader().load(BASE + e.jpg, t => { t.minFilter = t.magFilter = T.LinearFilter; t.generateMipmaps = false; t.wrapS = T.RepeatWrapping; ok(t); }, undefined, fail));
      const hdr = fetch(BASE + e.hdr).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(parseHDR);
      Promise.all([img, hdr]).then(([back, h]) => {
        const dt = new T.DataTexture(h.data, h.w, h.h, T.RGBAFormat, T.FloatType);
        dt.mapping = T.EquirectangularReflectionMapping; dt.minFilter = dt.magFilter = T.LinearFilter; dt.needsUpdate = true;
        const env = pmrem.fromEquirectangular(dt).texture; dt.dispose();
        done(cache[name] = { back, env, key: keyLight(h) });
      }).catch(err => {
        console.warn('3D 场景的全景加载失败', err);
        S.setMsg('failed');
      });
    }
    function setEnv(name) { const e = ENVS[name] || ENVS.royal; Object.assign(view, { yaw: e.yaw, dist: e.dist, capH: e.capH, turn: e.turn, pitch: e.pitch, fov: e.fov }); place(); loadEnv(name); }

    function resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      if (S.w !== w || S.h !== h) {
        S.w = w; S.h = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); S.dirty = true;
        const pr = renderer.getPixelRatio(); mirror.rt.setSize(Math.max(1, Math.round(w * pr * 0.5)), Math.max(1, Math.round(h * pr * 0.5)));
      }
    }
    function render() {
      if (S.room && S.room.floor) renderMirror(S.room.floor);
      renderer.render(scene, camera);
    }
    Object.assign(S, { ready: true, renderer, scene, camera, tex, setEnv, resize, render, view, place, rig });
    setEnv(S.pending || 'royal');
  }

  window.Scene3D = {
    show(canvas, panelCanvas) { if (!S.ready && window.THREE) build(canvas, panelCanvas); return S.ready; },
    touch() { if (S.ready) { S.tex.needsUpdate = true; S.dirty = true; } },      // 屏幕内容变了
    setLight(name) { if (S.ready) S.setEnv(name); else S.pending = name; },       // 换一个场景
    setLanguage() { if (S.ready && S.msgKey) S.setMsg(S.msgKey); },              // 换语言：重写正在显示的提示
    frame() {                                                                     // 只有画面变了才重新渲染
      if (!S.ready) return;
      S.resize();
      if (S.dirty && S.loaded) { S.render(); S.dirty = false; }
    },
    get state() { return S; },
  };
})();
