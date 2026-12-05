// SPDX-License-Identifier: Apache-2.0
// 在设备页面里试用「离线阅读」固件：找到 [data-reader-sim] 区块，点“启动固件”后启动固件 Worker，
// 把触摸和按键送进去，把画面贴到 3D 机身上。
// Try the Offline Reading firmware on a device page: find the [data-reader-sim] section and, after
// "Start the firmware", run the firmware worker, send touches and keys in, and put the image on the 3D body.
import {createReaderViewer} from './viewer.js?v=9';
import {initViewerFullscreen} from '../../assets/viewer-fullscreen.js?v=sim-1';

// 模拟器所用固件版本，也用来让浏览器换掉旧缓存。/ Firmware version in the simulator; also busts stale caches.
export const FIRMWARE='2026.12.02-preview';
// 网页版构建号：换了自带的书或重编了模拟器就加一，浏览器会重新下载并重新复制自带内容。
// Web build number: bump it after changing the built-in books or rebuilding, so browsers fetch and reseed.
const BUILD=`${FIRMWARE}-web6`;
const BASE=new URL('./',import.meta.url);
// 跨源隔离只在带这个参数的页面上开。/ Cross-origin isolation is only switched on for pages with this parameter.
const PARAM='firmware';

const root=document.querySelector('[data-reader-sim]');
if(root)mount(root);

function mount(root){
  const device=root.dataset.readerSim==='metalio'?'metalio':'pico';
  const q=s=>root.querySelector(s);
  const stage=q('.reader-sim-stage'),status=q('.reader-sim-status'),info=q('.refresh-info'),start=q('.reader-sim-start');
  const zh=()=>document.documentElement.lang==='zh-CN',t=(en,cn)=>zh()?cn:en;
  let viewer=null,worker=null,generation=0,lastStatus=null,cardIn=true,message=null,fullscreen=false,frozen=false;

  function say(en,cn){message=en===null?null:[en,cn];status.textContent=message?t(...message):'';}
  function setState(state){stage.dataset.state=state;q('.sim-actions').hidden=state!=='ready'&&state!=='loading';if(state==='ready')addFullscreen();}
  // 全屏：手机竖屏时机身能占满整个屏幕；重启等按钮收进底部面板。/ Full screen: on a phone in portrait the device fills the screen; Restart and the rest go into the bottom sheet.
  function addFullscreen(){
    if(fullscreen)return;fullscreen=true;
    initViewerFullscreen(stage,'[data-reader-sim] .sim-actions',{compactControls:true,
      hint:zh=>zh?'点击屏幕和按键操作 · 拖动机身旋转':'Tap the screen and keys · Drag the body to rotate',
      controlsLabel:(zh,open)=>zh?(open?'收起':'模拟器设置'):(open?'Hide':'Simulator settings')});
  }

  /* ---- 跨源隔离 / cross-origin isolation ---- */
  // 固件用多线程，需要 SharedArrayBuffer。GitHub Pages 不能加响应头：由 Service Worker 给带 ?firmware=1 的页面补上，再载入一次。
  // The firmware is multithreaded and needs SharedArrayBuffer. GitHub Pages cannot add the headers, so a
  // service worker adds them to pages loaded with ?firmware=1, and the page loads once more.
  async function isolate(){
    if(self.crossOriginIsolated)return true;
    const url=new URL(location.href);
    if(url.searchParams.get(PARAM)==='1')return false;
    if(!('serviceWorker' in navigator))return false;
    // 范围要覆盖设备页面和固件文件（Worker 按自己的网址找 Service Worker）。/ The scope must cover the device page and the firmware files (a worker is matched by its own URL).
    await navigator.serviceWorker.register(new URL('../coi-sw.js',BASE),{scope:new URL('../',BASE).pathname});
    await navigator.serviceWorker.ready;
    url.searchParams.set(PARAM,'1');url.hash=root.id;
    location.replace(url);return new Promise(()=>{});
  }

  /* ---- 固件 / firmware ---- */
  function post(msg){worker?.postMessage(msg);}
  // 固件按自己的节奏轮询触摸和按键：很快的点按要保持一小段时间，固件才看得到。
  // The firmware polls touch and keys at its own pace: a very quick tap is held briefly so the firmware sees it.
  const MIN_HOLD=90,downAt=new Map();
  function press(channel,msg){
    if(msg.down){downAt.set(channel,performance.now());post(msg);return;}
    const wait=MIN_HOLD-(performance.now()-(downAt.get(channel)??0));
    downAt.delete(channel);
    if(wait>0)setTimeout(()=>post(msg),wait);else post(msg);
  }
  function spawn(){
    worker?.terminate();
    const id=++generation;
    worker=new Worker(new URL(`./sim/worker.js?v=${BUILD}`,BASE));
    worker.onmessage=({data})=>{
      if(id!==generation)return;
      if(data.type==='frame'){if(!frozen)viewer?.setFrame(data);if(stage.dataset.state!=='ready'){setState('ready');say(null);}}
      else if(data.type==='status'){lastStatus=data;showStatus();}
      else if(data.type==='light')viewer?.setLight(data.level,data.warmth);
      else if(data.type==='restart')spawn();
    };
    worker.onerror=e=>{console.error(e);setState('error');say('The firmware stopped. Press Restart.','固件已停止，请点“重启”。');q('.sim-actions').hidden=false;};
    worker.postMessage({type:'boot',device,version:BUILD,base:new URL(`./sim/${device}/`,BASE).href});
    post({type:'realtime',on:q('.realtime input').checked});
    if(!cardIn)post({type:'card',present:false});
  }
  function showStatus(){
    const s=lastStatus;if(!s){info.textContent='';return;}
    const parts=[];
    if(s.mode)parts.push(`${s.mode} · ${s.ms} ms`);
    if(s.sleep===1)parts.push(t('locked — press power','已锁屏 · 按电源键唤醒'));
    else if(s.sleep===2)parts.push(t('off — press power','已关机 · 按电源键开机'));
    info.textContent=parts.join(' · ');
  }

  /* ---- 机身输入 / body input ---- */
  const SIDE_BITS={power:0,'volume-up':1,'volume-down':2,screenshot:3};
  function onButton(action,down){
    if(device==='pico'){if(action==='power'&&down)post({type:'power'});return;}
    press(`side${action}`,{type:'side',bit:SIDE_BITS[action],down});
  }
  function tap(x,y){post({type:'touch',down:true,x,y});setTimeout(()=>post({type:'touch',down:false,x,y}),90);}

  async function run(){
    start.hidden=true;setState('loading');say('Loading the device and firmware…','正在载入机身和固件…');
    if(!await isolate()){
      setState('error');q('.sim-actions').hidden=true;
      say('This browser cannot run the simulator (it needs SharedArrayBuffer). Try a recent Chrome, Edge, Firefox or Safari.','此浏览器无法运行模拟器（需要 SharedArrayBuffer）。请使用较新的 Chrome、Edge、Firefox 或 Safari。');
      return;
    }
    try{
      viewer=await createReaderViewer(q('.reader-sim-canvas'),{device,
        onTouch:({down,x,y})=>press('touch',{type:'touch',down,x,y}),
        onKey:(key,down)=>press(`key${key}`,{type:'key',key,down}),
        onButton});
      viewer.setLanguage(document.documentElement.lang);
      spawn();
    }catch(error){console.error(error);setState('error');say('The 3D model could not load. Reload the page to try again.','3D 模型加载失败，请刷新页面重试。');}
  }
  start.addEventListener('click',run);
  root.querySelectorAll('[data-sim-view]').forEach(b=>b.addEventListener('click',()=>viewer?.setView(b.dataset.simView)));

  /* ---- 模拟器按钮 / simulator buttons ---- */
  const cardButton=q('.sim-card');
  function updateCard(){cardButton.textContent=cardIn?t('Remove TF card','拔出 TF 卡'):t('Insert TF card','插入 TF 卡');}
  cardButton.addEventListener('click',()=>{cardIn=!cardIn;updateCard();post({type:'card',present:cardIn});});
  q('.realtime input').addEventListener('change',e=>post({type:'realtime',on:e.target.checked}));
  q('.sim-restart').addEventListener('click',()=>{if(viewer)spawn();});
  q('.sim-reset').addEventListener('click',()=>{
    if(!worker)return;
    if(!confirm(t('Erase this device’s reading progress, settings and books in this browser, and start from the original content?','清除这台设备在本浏览器里的阅读进度、设置和书籍，恢复初始内容？')))return;
    post({type:'reset'});
  });

  /* ---- 语言 / language ---- */
  // 页面自己的脚本切换语言时会改 <html lang>，这里跟着更新动态文字。
  // The page's own script changes <html lang> when switching language; follow it for the dynamic text.
  new MutationObserver(()=>{updateCard();showStatus();if(message)status.textContent=t(...message);viewer?.setLanguage(document.documentElement.lang);})
    .observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  updateCard();

  /* ---- 键盘 / keyboard ---- */
  const held=new Set();
  document.addEventListener('keydown',e=>{
    if(!viewer||e.target.closest?.('input,textarea,select')||e.metaKey||e.ctrlKey||e.altKey)return;
    const k=e.key.toLowerCase();
    if(held.has(k)){if(['arrowright','arrowleft','pagedown','pageup',' '].includes(k))e.preventDefault();return;}
    const next=['arrowright','pagedown',' '].includes(k),prev=['arrowleft','pageup'].includes(k);
    if(!next&&!prev&&!['p','1','2','3'].includes(k))return;
    // 方向键和空格只在焦点在模拟器上时接管，免得挡住页面滚动。/ Arrows and space only act when the simulator has focus, so page scrolling still works.
    if((next||prev)&&document.activeElement!==viewer.canvas)return;
    e.preventDefault();held.add(k);
    if(k==='p')onButton('power',true);
    else if(['1','2','3'].includes(k))press(`key${+k-1}`,{type:'key',key:+k-1,down:true});
    else if(device==='metalio')onButton(next?'volume-down':'volume-up',true);
    else tap(next?600:84,700);
  });
  document.addEventListener('keyup',e=>{
    const k=e.key.toLowerCase();if(!held.delete(k))return;
    if(k==='p')onButton('power',false);
    else if(['1','2','3'].includes(k))press(`key${+k-1}`,{type:'key',key:+k-1,down:false});
    else if(device==='metalio')onButton(['arrowright','pagedown',' '].includes(k)?'volume-down':'volume-up',false);
  });
  addEventListener('pagehide',()=>post({type:'sync'}));
  addEventListener('visibilitychange',()=>{if(document.hidden)post({type:'sync'});});

  // 给截图脚本用。/ For the image rendering script.
  window.__readerSim={get viewer(){return viewer;},device,get ready(){return stage.dataset.state==='ready';},tap,touch:(down,x,y)=>post({type:'touch',down,x,y}),freeze:on=>{frozen=on;},putFile:(path,bytes)=>post({type:'file',path,bytes}),key:(k,ms=120)=>{press(`key${k}`,{type:'key',key:k,down:true});setTimeout(()=>press(`key${k}`,{type:'key',key:k,down:false}),ms);}};

  // 点“启动”后页面重新载入：带着 ?firmware=1 回来时直接启动。/ After "Start" the page reloads; coming back with ?firmware=1 starts at once.
  if(new URLSearchParams(location.search).get(PARAM)==='1'){run();requestAnimationFrame(()=>root.scrollIntoView({block:'start'}));}
}
