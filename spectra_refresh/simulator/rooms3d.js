// 3D 场景里程序建模的真实部署现场和对应的设备（由 scene3d.js 调用，首次选中时才构建）。
// - 浦东机场 T1&2 磁浮站：白色 SMT 落地机柜、抛光花岗岩地面、青绿色站名牌、圆形吸顶音箱、"安全第一 服务至上"隔离带。
//   参考：ref_video_photo/全彩色电子纸看板落地浦东机场，不发光 低.mp4
// 尺寸都是按视频和照片估的。坐标：镜头在原点、高 1.6 m，默认朝 +z 看；设备立在镜头前方 dist 米处，
// 转身时设备沿这个圆移动，所以房间里固定的东西都放在这一圈以外。
// 每个房间返回 { group, floor, follow, keyDir, keyI, mirrorK, mirrorBlur, center }：
// floor 是要做平面反射的地面，follow 挂在设备落脚点上（不随屏幕转动），center 是生成环境光的位置。
(function () {
  'use strict';
  const ZH = '"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei",sans-serif';
  const SONG = '"Songti SC","STSong","Noto Serif SC","SimSun",serif';
  const EN = 'Inter,"Helvetica Neue",Arial,sans-serif';

  // 画布上的圆角矩形路径
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  function kit(C) {
    const T = C.T;
    // 彩色画布贴图（sRGB）；不平铺的贴图夹住边缘，免得边上渗出对面的颜色
    const paintTex = (w, h, paint, rep) => {
      const t = C.canvasTex(w, h, paint, rep); t.encoding = T.sRGBEncoding;
      if (!rep) t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
      return t;
    };
    const mat = o => new T.MeshStandardMaterial(o);
    const lamp = (k, c = [1, 1, 1]) => new T.MeshBasicMaterial({ color: new T.Color(c[0] * k, c[1] * k, c[2] * k) });   // 发光面，k > 1 是高动态范围的亮度
    const decal = (map) => mat({ map, transparent: true, depthWrite: false, roughness: 0.45 });                       // 印在表面上的字
    function put(parent, geo, m, x, y, z, o = {}) {
      const mesh = new T.Mesh(geo, m); mesh.position.set(x, y, z);
      if (o.rx) mesh.rotation.x = o.rx; if (o.ry) mesh.rotation.y = o.ry; if (o.rz) mesh.rotation.z = o.rz;
      mesh.castShadow = !!o.cast; mesh.receiveShadow = !!o.recv; parent.add(mesh); return mesh;
    }
    // 俯视是圆角矩形、竖直挤出的板块：底面在 y = 0，中心在原点；b 是边缘倒角
    const plate = (w, d, r, h, b = 0) => {
      const geo = new T.ExtrudeGeometry(C.rrect(w, d, r), { depth: h - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 10 });
      geo.rotateX(-Math.PI / 2); geo.translate(0, b, 0); return geo;
    };
    return { T, paintTex, mat, lamp, decal, put, plate, rnd: C.rnd };
  }

  // ---------- 设备：SMT 落地机柜 ----------
  // 侧面看像一把椅子：下半截是方形箱体，正面垂直；上半截是装屏幕的板，从箱体顶部往后仰约 12°；
  // 板的背后露出箱体的平顶。侧面沿轮廓有一条青蓝色细线，底座比机身宽，中间一圈蓝色灯带。
  // 尺寸按视频实测：屏幕是两块 31.5 寸 Spectra 6 横屏上下拼接（每块可视区 0.696 × 0.392 m），机身宽约 0.84 m、高约 1.75 m。
  function kiosk(C) {
    const { T, mat, put, plate, paintTex, decal } = kit(C), g = new T.Group();
    const white = new T.MeshPhysicalMaterial({ color: 0xf3f4f3, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15 });
    const backGray = mat({ color: 0xd6d9db, roughness: 0.55 });
    const cyan = mat({ color: 0x37bde6, roughness: 0.3, emissive: 0x1aa0d0, emissiveIntensity: 0.35 });
    const blue = mat({ color: 0x2161c4, roughness: 0.35 });
    const glow = new T.MeshBasicMaterial({ color: new T.Color(0.3, 0.7, 2.4) });                 // 底座灯带
    const S = { cast: true, recv: true };
    const W = 0.828, B = 0.006, BW = W + 2 * B, BD = 0.6, ZF = 0.26, ZC = ZF - BD / 2;          // 板宽、倒角、机身宽、箱体深、正面位置、箱体中心
    // 底座：蓝色底边、白色、发光灯带、白色顶板
    put(g, plate(BW + 0.07, BD + 0.07, 0.06, 0.012), blue, 0, 0, ZC, S);
    put(g, plate(BW + 0.06, BD + 0.06, 0.055, 0.025), white, 0, 0.012, ZC, S);
    put(g, plate(BW + 0.055, BD + 0.055, 0.052, 0.022), glow, 0, 0.037, ZC);
    put(g, plate(BW + 0.07, BD + 0.07, 0.06, 0.036, 0.004), white, 0, 0.059, ZC, S);
    // 下部箱体，靠近底部一圈青蓝色细线
    const H0 = 0.095, H1 = 0.62;
    put(g, plate(BW, BD, 0.05, H1 - H0, 0.004), white, 0, H0, ZC, S);
    put(g, plate(BW + 0.003, BD + 0.003, 0.051, 0.008), cyan, 0, H0 + 0.03, ZC);
    // 屏幕板：只有顶上两个角是圆的，正面在板的局部 z = 0
    const TH = 0.21, L = 1.155, t = 0.09, r = 0.1;
    const sl = new T.Group(); sl.position.set(0, H1, ZF); sl.rotation.x = -TH; g.add(sl);
    const sh = new T.Shape();
    sh.moveTo(-W / 2, 0); sh.lineTo(W / 2, 0); sh.lineTo(W / 2, L - r); sh.quadraticCurveTo(W / 2, L, W / 2 - r, L);
    sh.lineTo(-W / 2 + r, L); sh.quadraticCurveTo(-W / 2, L, -W / 2, L - r); sh.lineTo(-W / 2, 0);
    const sg = new T.ExtrudeGeometry(sh, { depth: t - 2 * B, bevelEnabled: true, bevelSize: B, bevelThickness: B, bevelSegments: 3, curveSegments: 12 });
    sg.translate(0, 0, -(t - B));
    put(sl, sg, white, 0, 0, 0, S);
    // 屏幕：两块横屏上下拼成的竖屏（拼缝约 2 mm，画在屏幕画面里），四周一圈不显示的黑边，上面是和其他设备一样的 AG 玻璃
    const PW = 0.696, PH = 0.392 * 2 + 0.002, PV = 0.15 + PH / 2;
    put(sl, new T.PlaneGeometry(PW + 0.022, PH + 0.022), C.bezelMat, 0, PV, 0.0008);
    put(sl, new T.PlaneGeometry(PW, PH), C.screenMat, 0, PV, 0.0012);
    // 正面印字：上方"温馨提示"，箱体正面 SMT 标志和"上海磁浮列车"
    const head = paintTex(512, 128, (c, w, h) => {
      c.fillStyle = '#7b7f84'; c.font = `400 84px ${SONG}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('温馨提示', w / 2, h / 2 + 4);
    });
    put(sl, new T.PlaneGeometry(0.3, 0.075), decal(head), 0, 1.03, 0.0008);
    const logo = paintTex(512, 256, (c, w, h) => {
      c.strokeStyle = '#5c6670'; c.lineWidth = 7; c.beginPath(); c.ellipse(w / 2, 70, 74, 24, 0, Math.PI * 1.06, Math.PI * 1.94); c.stroke();   // 车头轮廓的弧线
      c.fillStyle = '#4a535c'; c.textAlign = 'center'; c.font = `italic 700 44px ${EN}`; c.fillText('SMT', w / 2 + 6, 100);
      c.fillStyle = '#5d646b'; c.font = `500 54px ${ZH}`; c.fillText('上海磁浮列车', w / 2, 172);
      c.font = `400 26px ${EN}`; c.fillText('Shanghai Maglev Train', w / 2, 214);
    });
    put(g, new T.PlaneGeometry(0.34, 0.17), decal(logo), 0, 0.4, ZF + 0.0045);
    // 背面：浅灰色背板和一个走线口
    put(sl, new T.PlaneGeometry(W - 0.05, L - 0.12), backGray, 0, (L - 0.12) / 2 + 0.02, -t - 0.0008, { ry: Math.PI });
    put(sl, new T.PlaneGeometry(0.08, 0.05), mat({ color: 0x3a3d40, roughness: 0.8 }), 0, 0.32, -t - 0.0014, { ry: Math.PI });
    // 两侧的青蓝色细线：沿屏幕板侧面往下，到箱体侧面继续往下
    for (const s of [-1, 1]) {
      put(sl, new T.BoxGeometry(0.003, L - 0.12, 0.014), cyan, s * (BW / 2 + 0.0008), (L - 0.12) / 2, -t / 2);
      put(g, new T.BoxGeometry(0.003, H1 - H0, 0.014), cyan, s * (BW / 2 + 0.0008), (H0 + H1) / 2, ZF - 0.058);
    }
    return g;
  }

  // 不锈钢隔离柱和印字的绿色隔离带
  function stanchions(k) {
    const { T, mat, put, paintTex } = k;
    const postMat = new T.MeshStandardMaterial({ color: 0xdfe2e5, metalness: 1, roughness: 0.18 });
    const baseMat = mat({ color: 0x2b2d30, metalness: 0.6, roughness: 0.4 });
    const beltTex = paintTex(1024, 56, (c, w, h) => {
      c.fillStyle = '#138a4b'; c.fillRect(0, 0, w, h);
      for (const ox of [0, w / 2]) {
        c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.ellipse(ox + 56, 30, 34, 11, 0, Math.PI * 1.06, Math.PI * 1.94); c.stroke();
        c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = `italic 700 15px ${EN}`; c.fillText('SMT', ox + 42, 41);
        c.font = `500 32px ${ZH}`; c.fillText('安全第一  服务至上', ox + 118, 29);
      }
    }, [1, 1]);
    const beltMat = mat({ map: beltTex, side: T.DoubleSide, roughness: 0.6 });
    const post = (parent, x, z) => {
      put(parent, new T.CylinderGeometry(0.028, 0.028, 0.9, 24), postMat, x, 0.47, z, { cast: true });
      put(parent, new T.CylinderGeometry(0.17, 0.18, 0.025, 40), baseMat, x, 0.0125, z, { cast: true, recv: true });
      put(parent, new T.CylinderGeometry(0.042, 0.04, 0.08, 24), postMat, x, 0.95, z, { cast: true });
    };
    const belt = (parent, x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1), geo = new T.PlaneGeometry(len, 0.05), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 0.92);          // 一段 0.92 m 印两遍字
      const m = put(parent, geo, beltMat, (x1 + x2) / 2, 0.93, (z1 + z2) / 2, { cast: true });
      m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    };
    return { post, belt };
  }

  // ---------- 浦东机场 T1&2 磁浮站 ----------
  function maglev(C) {
    const k = kit(C), { T, mat, lamp, put, paintTex, rnd } = k, room = new T.Group(), follow = new T.Group();
    const CY = 5.2;                                                       // 吊顶高度
    // 地面：浅灰色带黑、白、灰、浅褐斑点的抛光花岗岩，1.2 m 一块
    const floorTex = paintTex(1024, 1024, (c, w, h) => {
      c.fillStyle = '#b1b0ab'; c.fillRect(0, 0, w, h);
      const im = c.getImageData(0, 0, w, h), d = im.data;
      for (let i = 0; i < w * h; i++) { const v = (rnd() - 0.5) * 16; d[i * 4] += v; d[i * 4 + 1] += v; d[i * 4 + 2] += v; }
      c.putImageData(im, 0, 0);
      for (let i = 0; i < 26000; i++) {
        const x = rnd() * w, y = rnd() * h, s = 0.6 + Math.pow(rnd(), 3) * 3.2, q = rnd();
        c.fillStyle = q < 0.45 ? `rgba(40,40,42,${0.5 + rnd() * 0.5})` : q < 0.7 ? 'rgba(110,108,104,.8)' : q < 0.9 ? 'rgba(240,240,236,.9)' : 'rgba(170,150,135,.8)';
        c.beginPath(); c.ellipse(x, y, s, s * (0.6 + rnd() * 0.4), rnd() * 3, 0, 6.3); c.fill();
      }
      c.fillStyle = 'rgba(96,96,94,.6)'; c.fillRect(0, 0, w, 2); c.fillRect(0, h / 2, w, 2); c.fillRect(0, 0, 2, h); c.fillRect(w / 2, 0, 2, h);   // 接缝
    }, [30, 30]);
    const floor = put(room, new T.PlaneGeometry(72, 72), mat({ map: floorTex, roughness: 0.42 }), 0, 0, 6, { rx: -Math.PI / 2, recv: true });
    // 吊顶：白色方板，2.4 m 一个方形筒灯
    const ceilTex = paintTex(256, 256, (c, w, h) => { c.fillStyle = '#e9e9e6'; c.fillRect(0, 0, w, h); c.fillStyle = '#b9bab8'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 3, h); }, [60, 60]);
    put(room, new T.PlaneGeometry(72, 72), mat({ map: ceilTex, roughness: 0.85 }), 0, CY, 6, { rx: Math.PI / 2 });
    const lampGeo = new T.PlaneGeometry(0.34, 0.34); lampGeo.rotateX(Math.PI / 2);
    const spots = []; for (let x = -26.4; x <= 26.5; x += 2.4) for (let z = -13.2; z <= 30; z += 2.4) spots.push([x, z]);
    const lights = new T.InstancedMesh(lampGeo, lamp(17), spots.length), m4 = new T.Matrix4();
    spots.forEach(([x, z], i) => lights.setMatrixAt(i, m4.makeTranslation(x, CY - 0.005, z))); room.add(lights);
    // 四面墙
    const wallMat = mat({ color: 0xe4e0d8, roughness: 0.75 });
    const wall = (w, x, z, ry) => put(room, new T.PlaneGeometry(w, CY), wallMat, x, CY / 2, z, { ry });
    wall(60, 0, -15, 0); wall(60, 0, 31, Math.PI); wall(46, -30, 8, Math.PI / 2); wall(46, 30, 8, -Math.PI / 2);
    // 米白色石材包的方柱
    const stoneTex = paintTex(256, 1024, (c, w, h) => {
      c.fillStyle = '#e6e0d4'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 3000; i++) { c.fillStyle = `rgba(${150 + rnd() * 60 | 0},${140 + rnd() * 50 | 0},${120 + rnd() * 40 | 0},${0.08 + rnd() * 0.12})`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); }
      c.fillStyle = 'rgba(120,112,100,.5)'; for (let y = 0; y < h; y += h / 8) c.fillRect(0, y, w, 2); c.fillRect(w / 2, 0, 2, h);
    });
    const stone = mat({ map: stoneTex, roughness: 0.5 });
    for (const [x, z] of [[-6.5, 4], [6.5, 4], [-6.5, -7], [6.5, -7], [-6.5, 16], [6.5, 16], [-19, 4], [19, 4], [-19, 16], [19, 16], [-19, -7], [19, -7]])
      put(room, new T.BoxGeometry(1.1, CY, 1.1), stone, x, CY / 2, z);
    // 横梁：正面一排圆形吸顶音箱，下面吊着青绿色站名牌
    const beamZ = 10;
    put(room, new T.BoxGeometry(60, 1.3, 0.9), mat({ color: 0xf0efec, roughness: 0.6 }), 0, CY - 0.65, beamZ);
    const ringMat = new T.MeshPhysicalMaterial({ color: 0xf4f4f2, roughness: 0.35, clearcoat: 0.5 }), holeMat = mat({ color: 0x111214, roughness: 0.9 });
    for (let x = -13.5; x <= 13.5; x += 3) {
      put(room, new T.CylinderGeometry(0.2, 0.22, 0.07, 40), ringMat, x, CY - 0.62, beamZ - 0.48, { rx: Math.PI / 2 });
      put(room, new T.CylinderGeometry(0.115, 0.115, 0.072, 32), holeMat, x, CY - 0.62, beamZ - 0.485, { rx: Math.PI / 2 });
    }
    const signTex = paintTex(2816, 200, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#16a3a0'); gr.addColorStop(1, '#0c8a87'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 0, w, 3);
      // 左段：磁浮线图标和线路名
      c.fillStyle = '#fff'; rr(c, 40, 30, 140, 140, 18); c.fill();
      c.fillStyle = '#0c8a87'; rr(c, 68, 56, 84, 74, 16); c.fill();
      c.fillStyle = '#fff'; c.fillRect(80, 70, 60, 24); c.fillStyle = '#0c8a87'; c.fillRect(74, 138, 72, 8);
      c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
      c.font = `500 84px ${ZH}`; c.fillText('磁浮线', 212, 112); c.font = `400 40px ${EN}`; c.fillText('Maglev Line', 214, 162);
      c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(560, 30, 3, 140);
      // 站名
      c.fillStyle = '#fff'; c.textAlign = 'center';
      c.font = `500 108px ${ZH}`; c.fillText('浦东1号2号航站楼站', w * 0.56, 114);
      c.font = `400 46px ${EN}`; c.fillText('Pudong Airport Terminal 1&2 Station', w * 0.56, 172);
    });
    const signMat = mat({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.5 });
    const teal = mat({ color: 0x0c8a87, roughness: 0.5 });
    put(room, new T.BoxGeometry(11, 0.78, 0.14), [teal, teal, teal, teal, signMat, signMat], 0, 3.1, beamZ - 0.2);
    for (const x of [-4.5, 4.5]) put(room, new T.CylinderGeometry(0.015, 0.015, 0.42, 12), holeMat, x, 3.7, beamZ - 0.2);
    // 远处：绿色吊牌、闸机、安检机
    const greenTex = paintTex(512, 128, (c, w, h) => {
      c.fillStyle = '#12a150'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff';
      c.beginPath(); c.moveTo(w / 2 - 70, h / 2 - 8); c.lineTo(w / 2 + 30, h / 2 - 8); c.lineTo(w / 2 + 30, h / 2 - 30); c.lineTo(w / 2 + 80, h / 2);
      c.lineTo(w / 2 + 30, h / 2 + 30); c.lineTo(w / 2 + 30, h / 2 + 8); c.lineTo(w / 2 - 70, h / 2 + 8); c.closePath(); c.fill();
    });
    const gMat = mat({ map: greenTex, emissiveMap: greenTex, emissive: 0xffffff, emissiveIntensity: 0.8 });
    for (const x of [-8, -2.5, 3, 8.5]) put(room, new T.BoxGeometry(1.1, 0.28, 0.08), gMat, x, 4.35, 15.5);
    const gateMat = mat({ color: 0xd9dcdf, roughness: 0.35, metalness: 0.2 }), gateTop = mat({ color: 0x23272b, roughness: 0.3 }), led = lamp(3, [0.2, 1, 0.45]);
    for (let x = -6; x <= 6.01; x += 1) {
      put(room, new T.BoxGeometry(0.24, 1, 1.5), gateMat, x, 0.5, 19);
      put(room, new T.BoxGeometry(0.25, 0.04, 1.5), gateTop, x, 1.02, 19);
      put(room, new T.BoxGeometry(0.1, 0.03, 0.02), led, x, 0.95, 18.24);
    }
    const xr = mat({ color: 0xe3e5e6, roughness: 0.45 }), dark = mat({ color: 0x2a2d31, roughness: 0.6 });
    for (const x of [-9.5, 9.5]) {
      put(room, new T.BoxGeometry(2.6, 1.35, 1.1), xr, x, 0.675, 13);
      for (const s of [-1, 1]) {
        put(room, new T.BoxGeometry(0.02, 0.55, 0.8), dark, x + s * 1.31, 0.78, 13);
        put(room, new T.BoxGeometry(1.2, 0.08, 0.8), dark, x + s * 1.9, 0.72, 13);
      }
    }
    // 隔离带：设备四周一圈（跟着设备走，正面敞开），两边远处还有排队的通道
    const { post, belt } = stanchions(k);
    const ex = 0.85, eb = -0.8, ef = 0.55;
    for (const [x, z] of [[-ex, ef], [-ex, eb], [0, eb], [ex, eb], [ex, ef]]) post(follow, x, z);
    belt(follow, -ex, ef, -ex, eb); belt(follow, -ex, eb, 0, eb); belt(follow, 0, eb, ex, eb); belt(follow, ex, eb, ex, ef);
    for (const x of [4.8, 6.2, 7.6, -4.8, -6.2]) {
      let prev = null;
      for (let z = 1.2; z <= 9; z += 1.7) { post(room, x, z); if (prev !== null) belt(room, x, prev, x, z); prev = z; }
    }
    return { group: room, floor, follow, keyDir: [0.2, 1, 0.35], keyI: 1.6, mirrorK: 0.1, mirrorBlur: 0.0035, center: [0, 1.6, 3] };
  }

  window.Rooms3D = { kiosk, maglev };
})();
