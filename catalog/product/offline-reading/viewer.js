// SPDX-License-Identifier: Apache-2.0
// 「离线阅读」模拟器的 3D 机身：小纸 Pico 或无名 Metalio。屏幕贴固件画面，
// 点屏幕是触摸，点正面三键和侧键是按键，拖动其他地方旋转机身。
// 3D body for the Offline Reading simulator: Read Pico or Metalio. The screen shows the
// firmware's image; clicking the screen touches it, the front keys and side keys press, and
// dragging anywhere else turns the device.
import {Scene,Color,CanvasTexture,SRGBColorSpace,PerspectiveCamera,WebGLRenderer,HemisphereLight,DirectionalLight,PMREMGenerator,Vector3,ACESFilmicToneMapping,OrbitControls,GLTFLoader,RoomEnvironment} from '../prototype/vendor/three-runtime.js';

const W=684,H=1216,KEY_Y=1500;
// 各机型：模型、屏幕网格、正面三键（左中右）和侧键。/ Per device: model, screen mesh, front keys (left, center, right) and side keys.
export const DEVICES={
  pico:{model:'../mindreset-read-pico/models/device.glb?v=screen-1',screen:'Pico_display',
    keys:['Pico_touch_-16','Pico_touch_home','Pico_touch_16'],keyZone:[.0085,.0045],grayKeys:true,
    buttons:[{mesh:'mindreset-read-pico_1_Buttons',action:'power'}],reach:.0035},
  metalio:{model:'../metalio-eink4-plus-47/models/device.glb?v=screen-1',screen:'metalio-eink4-plus-47_10_Screen',
    keys:['Metalio_front_round_touch','metalio-eink4-plus-47_10_TouchCenter','metalio-eink4-plus-47_10_TouchRight'],
    buttons:[{mesh:'metalio-eink4-plus-47_0_Buttons',action:'screenshot'},{mesh:'metalio-eink4-plus-47_8_Buttons',action:'volume'},{mesh:'metalio-eink4-plus-47_1_Buttons',action:'power'}],reach:.0022},
};
const LABELS={
  power:['Power','电源键'],screenshot:['Record key','录音键'],'volume-up':['Volume up · previous page','音量上 · 上一页'],'volume-down':['Volume down · next page','音量下 · 下一页'],
  // 两台机器的正面三键排法不同。/ The two devices lay out their three front keys differently.
  key0:{pico:['Highlight / look-up switch','划线/查词切换'],metalio:['Back','返回']},
  key1:{pico:['Back','返回'],metalio:['Highlight / look-up switch','划线/查词切换']},
  key2:{pico:['Full refresh','全刷'],metalio:['Full refresh','全刷']},
};

export async function createReaderViewer(container,{device='pico',onTouch=()=>{},onKey=()=>{},onButton=()=>{}}={}){
  const spec=DEVICES[device];
  const scene=new Scene();scene.background=new Color('#edf0f2');
  const camera=new PerspectiveCamera(32,1,.01,2),renderer=new WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.toneMapping=ACESFilmicToneMapping;
  const canvas=renderer.domElement;canvas.tabIndex=0;canvas.setAttribute('role','application');container.append(canvas);
  const controls=new OrbitControls(camera,canvas);controls.enablePan=false;controls.minDistance=.1;controls.maxDistance=.55;controls.rotateSpeed=.65;
  const room=new RoomEnvironment(),pmrem=new PMREMGenerator(renderer),env=pmrem.fromScene(room,.04);
  scene.environment=env.texture;scene.environmentIntensity=.7;room.dispose();pmrem.dispose();
  scene.add(new HemisphereLight(0xffffff,0xb5bdc3,.6));const light=new DirectionalLight(0xffffff,.4);light.position.set(-1,2,3);scene.add(light);
  const screen=document.createElement('canvas');screen.width=W;screen.height=H;
  const ctx=screen.getContext('2d',{alpha:false});ctx.fillStyle='#d8d8d8';ctx.fillRect(0,0,W,H);
  const texture=new CanvasTexture(screen);texture.flipY=false;texture.colorSpace=SRGBColorSpace;
  texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  let model,screenMesh,screenMaterial,disposed=false,language='en',gesture=null,hover=null;
  const keyZones=[],buttons=[];
  // 换机型时旧查看器的监听要一起撤掉，否则旧模型还会收到点击。/ Remove this viewer's listeners on dispose, or an old model keeps receiving clicks after a device switch.
  const listening=new AbortController(),signal=listening.signal;

  function render(){if(!disposed)renderer.render(scene,camera);}
  controls.addEventListener('change',render);

  // 指针射线在模型里的第一个交点。/ First model hit along the pointer ray.
  function hit(e){
    if(!model)return null;
    const box=canvas.getBoundingClientRect();
    const ray={origin:camera.position.clone(),direction:new Vector3((e.clientX-box.left)/box.width*2-1,1-(e.clientY-box.top)/box.height*2,.5).unproject(camera).sub(camera.position).normalize()};
    const hits=[];model.traverseVisible(o=>{if(o.isMesh)o.raycast({ray,near:camera.near,far:camera.far},hits);});
    hits.sort((a,b)=>a.distance-b.distance);hits.ray=ray;return hits;
  }
  // 侧键很小：射线离按键足够近也算按到（机身上或刚好擦过边缘）。
  // Side keys are small: a ray passing close enough to one counts as pressing it (on the body or just past the edge).
  function nearButton(ray){
    let best=null,bestD=Infinity;
    for(const b of buttons){
      const local=new Vector3().copy(ray.direction).multiplyScalar(new Vector3().subVectors(b.center,ray.origin).dot(ray.direction)).add(ray.origin);
      const d=local.sub(b.center);
      // 沿按键长边（y）放宽到半长加余量，其他方向只用余量。/ Allow half the key length plus the margin along y, only the margin across.
      const over=Math.max(0,Math.abs(d.y)-b.halfY),dist=Math.hypot(d.x,over,d.z);
      if(dist<spec.reach&&dist<bestD){best=b;bestD=dist;}
    }
    return best;
  }
  // 交点对应的操作：屏幕坐标、正面键或侧键。/ What a hit means: screen pixel, front key or side key.
  function buttonTarget(b,y){
    const action=b.action==='volume'?(y>b.cy?'volume-up':'volume-down'):b.action;
    return {type:'button',action,button:b};
  }
  function target(e){
    const hits=hit(e)||[],h=hits[0];
    if(!h){const b=hits.ray&&nearButton(hits.ray);return b?buttonTarget(b,b.center.y):null;}
    // 屏幕上面盖着玻璃和触摸层；紧挨着第一层的屏幕交点也算点到屏幕。
    // Glass and the touch layer sit over the screen; a screen hit right behind the first layer still counts.
    const s=hits.find(x=>x.object===screenMesh);
    if(s?.uv&&s.distance-h.distance<.0015)return {type:'screen',x:Math.max(0,Math.min(W-1,Math.floor(s.uv.x*W))),y:Math.max(0,Math.min(H-1,Math.floor(s.uv.y*H)))};
    if(h.object===screenMesh&&h.uv)return {type:'screen',x:Math.max(0,Math.min(W-1,Math.floor(h.uv.x*W))),y:Math.max(0,Math.min(H-1,Math.floor(h.uv.y*H)))};
    const p=model.worldToLocal(h.point.clone());
    for(const k of keyZones)if(p.z>k.z-.0012&&Math.abs(p.x-k.x)<k.hw&&Math.abs(p.y-k.y)<k.hh)return {type:'key',key:k.key};
    for(const b of buttons)if(h.object===b.mesh)return buttonTarget(b,p.y);
    const b=nearButton(hits.ray);
    if(b){
      // 射线在按键附近的位置决定音量键上下半。/ Where the ray passes the key picks the volume rocker's half.
      const t=new Vector3().subVectors(b.center,hits.ray.origin).dot(hits.ray.direction);
      return buttonTarget(b,hits.ray.origin.y+hits.ray.direction.y*t);
    }
    return null;
  }
  function label(t){
    if(!t)return '';const zh=language==='zh-CN';
    if(t.type==='key'){const l=LABELS[`key${t.key}`][device];return zh?l[1]:l[0];}
    if(t.type==='button'){const l=LABELS[t.action];return zh?l[1]:l[0];}
    return '';
  }
  function press(b,down){b.mesh.position.x=b.x0-(down?.0004:0);render();}

  function toScreen(e){const t=target(e);return t?.type==='screen'?t:null;}
  // 捕获阶段先判断：点到屏幕或按键就自己处理，不交给旋转控制。
  // Decide in the capture phase: screen and key presses are handled here and never reach the orbit controls.
  container.addEventListener('pointerdown',e=>{
    if(e.button!==0||gesture)return;
    const t=target(e);if(!t)return;
    e.stopPropagation();e.preventDefault();canvas.focus({preventScroll:true});
    gesture={id:e.pointerId,...t};
    if(t.type==='screen')onTouch({down:true,x:t.x,y:t.y});
    else if(t.type==='key')onKey(t.key,true);
    else {press(t.button,true);onButton(t.action,true);}
    window.addEventListener('pointermove',move,{signal});window.addEventListener('pointerup',up,{signal});window.addEventListener('pointercancel',up,{signal});
  },{capture:true,signal});
  function move(e){
    if(!gesture||e.pointerId!==gesture.id||gesture.type!=='screen')return;
    const box=canvas.getBoundingClientRect();
    // 拖出屏幕时沿用最后的位置。/ Dragging off the screen keeps the last position.
    const t=toScreen(e);if(t){gesture.x=t.x;gesture.y=t.y;}
    if(e.clientX>=box.left&&e.clientX<=box.right)onTouch({down:true,x:gesture.x,y:gesture.y});
  }
  function up(e){
    if(!gesture||e.pointerId!==gesture.id)return;
    const g=gesture;gesture=null;
    window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);
    if(g.type==='screen')onTouch({down:false,x:g.x,y:g.y});
    else if(g.type==='key')onKey(g.key,false);
    else {press(g.button,false);onButton(g.action,false);}
  }
  canvas.addEventListener('pointermove',e=>{
    if(gesture||e.buttons)return;
    const t=target(e),text=label(t);
    canvas.style.cursor=t?'pointer':'grab';
    if(text!==hover){hover=text;canvas.title=text;}
  },{signal});
  window.addEventListener('blur',()=>{if(gesture)up({pointerId:gesture.id});},{signal});

  const resize=new ResizeObserver(()=>{
    const {width,height}=container.getBoundingClientRect();if(!width||!height)return;
    renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
    // 画布大小变了（比如进出全屏）就按新比例缩放镜头距离，机身保持占满。/ When the canvas changes size (e.g. full screen), rescale the camera distance so the body keeps filling it.
    if(fit){const next=fitDistance(),offset=camera.position.clone().sub(controls.target).multiplyScalar(next/fit);camera.position.copy(controls.target).add(offset);controls.update();fit=next;}
    render();
  });resize.observe(container);
  let fit=null;

  function fitDistance(){
    const h=.122,w=.07;
    return Math.max(h,w/camera.aspect)/(2*Math.tan(camera.fov*Math.PI/360))*(container.closest('.viewer-fullscreen-stage')?1.06:1.18);
  }
  function setView(view='front'){
    const d=Math.max(controls.minDistance,Math.min(controls.maxDistance,fitDistance()));fit=d;
    const dirs={front:[0,0,1],back:[0,0,-1],side:[1,0,.18],angle:[.42,.16,1]};
    camera.position.set(...dirs[view]||dirs.front).normalize().multiplyScalar(d);
    controls.target.set(0,0,0);controls.update();render();
  }
  function setFrame({width,height,pixels}){
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels),width,height),0,0);texture.needsUpdate=true;render();
  }
  // 前光：亮度 0..3，冷暖 0..2。/ Frontlight: level 0..3, warmth 0..2.
  function setLight(level=0,warmth=1){
    if(!screenMaterial)return;
    const k=level?1+.045*level:1,warm=(warmth-1)*.035*level;
    screenMaterial.color.setRGB(k*(1+warm*.6),k,k*(1-warm));render();
  }
  function setLanguage(lang){language=lang;canvas.setAttribute('aria-label',lang==='zh-CN'
    ?'阅读器模拟器。点击屏幕操作，点击屏幕下方三键和侧键按键，拖动机身旋转。'
    :'Reader simulator. Click the screen to touch, click the three keys below it and the side keys to press, drag the body to rotate.');}
  function dispose(){disposed=true;listening.abort();resize.disconnect();controls.dispose();env.dispose();texture.dispose();model?.traverse(o=>{o.geometry?.dispose();for(const m of o.material?[].concat(o.material):[])m.dispose();});renderer.dispose();canvas.remove();}

  try{
    model=(await new GLTFLoader().loadAsync(new URL(spec.model,import.meta.url).href)).scene;
    model.updateMatrixWorld(true);
    screenMesh=model.getObjectByName(spec.screen);
    // 屏幕网格自带的 UV 不一定覆盖整幅画面：按模型坐标重新铺一遍，左上角是画面原点。
    // The screen mesh's own UVs need not span the image: rebuild them from model coordinates, top-left at the origin.
    {
      const g=screenMesh.geometry,pos=g.attributes.position,v=new Vector3(),pts=[];
      for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(screenMesh.matrixWorld);pts.push([v.x,v.y]);}
      const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
      const uv=new Float32Array(pos.count*2);pts.forEach(([x,y],i)=>{uv[i*2]=(x-x0)/(x1-x0);uv[i*2+1]=(y1-y)/(y1-y0);});
      g.setAttribute('uv',new pos.constructor(uv,2));
      screenMaterial=screenMesh.material.clone();screenMesh.material=screenMaterial;
      if(screenMaterial.isMeshBasicMaterial){screenMaterial.color.set('#ffffff');screenMaterial.map=texture;}
      else {screenMaterial.color.set('#000000');screenMaterial.emissive.set('#ffffff');screenMaterial.emissiveMap=texture;}
      screenMaterial.toneMapped=false;screenMaterial.needsUpdate=true;
    }
    // 小纸三键统一用中键的灰色（模型里左键是橙色）；无名左边的圆键本来就是橙色，不改。
    // Pico's three keys all use the centre key's gray (the model colours the left one orange); Metalio's round left key stays orange.
    if(spec.grayKeys){const gray=model.getObjectByName(spec.keys[1]).material;for(const name of spec.keys)model.getObjectByName(name).material=gray;}
    spec.keys.forEach((name,key)=>{
      const o=model.getObjectByName(name);o.geometry.computeBoundingBox();
      const b=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld),c=b.getCenter(new Vector3());
      // 小纸的三键是细短线，按固定大小的区域点；无名的键本身就是按钮形状，按各自大小稍放宽，互不重叠。
      // Pico keys are thin marks, so they get fixed-size zones; Metalio keys are button-shaped, so each zone is its own size plus a little.
      const [hw,hh]=spec.keyZone||[(b.max.x-b.min.x)/2+.001,(b.max.y-b.min.y)/2+.0015];
      keyZones.push({key,x:c.x,y:c.y,z:b.max.z,hw,hh});
    });
    for(const {mesh,action} of spec.buttons){
      const o=model.getObjectByName(mesh);o.geometry.computeBoundingBox();
      const b=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      const center=b.getCenter(new Vector3());
      buttons.push({mesh:o,action,x0:o.position.x,cy:center.y,center,halfY:(b.max.y-b.min.y)/2});
    }
    scene.add(model);setView('front');
  }catch(error){dispose();throw error;}
  return {setBackground(color){scene.background=new Color(color);render();},setFrame,
    // 给截图脚本用：屏幕画布，改完调用 refreshScreen。/ For the image script: the screen canvas; call refreshScreen after drawing on it.
    screen,refreshScreen(){texture.needsUpdate=true;render();},setLight,setView,setLanguage,dispose,render,canvas,
    keyPoint(key){const k=keyZones[key];if(!k)return null;const p=model.localToWorld(new Vector3(k.x,k.y,k.z)).project(camera),box=canvas.getBoundingClientRect();return {x:box.left+(p.x+1)*box.width/2,y:box.top+(1-p.y)*box.height/2};},
    screenPoint(x,y){const g=screenMesh.geometry;g.computeBoundingBox();const b=g.boundingBox.clone().applyMatrix4(screenMesh.matrixWorld);
      const p=model.localToWorld(new Vector3(b.min.x+x/W*(b.max.x-b.min.x),b.max.y-y/H*(b.max.y-b.min.y),b.max.z)).project(camera),box=canvas.getBoundingClientRect();
      return {x:box.left+(p.x+1)*box.width/2,y:box.top+(1-p.y)*box.height/2};}};
}
export {W as SCREEN_W,H as SCREEN_H,KEY_Y};
