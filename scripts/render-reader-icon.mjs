// 渲染「离线阅读 by apov」图标和目录卡片：米白圆角底上 2×2 写“离线阅读”，右下角小 apov 标志（assets/images/apov_icons/logo-apov.JPG）。
// Render the Offline Reading by apov icon and catalog card: “离线阅读” in a 2×2 grid on a cream rounded square, with a small apov logo
// (assets/images/apov_icons/logo-apov.JPG) in the bottom-right corner.
// 字用固件默认的阅读字体霞鹜臻楷（模拟器构建里裁出的那份）。/ The characters use the firmware's default reading font, LXGW ZhenKai (the subset from the simulator build).
//   node scripts/render-reader-icon.mjs [字体文件 / font file]
import {chromium} from '/Users/Ke/side_projects/obook5_3d_model/node_modules/@playwright/test/index.mjs';
import fs from 'node:fs';
const DIR='catalog/product/offline-reading/media/';
const FONT_FILE=process.argv[2]||'scripts/simple-offline-reading-wasm/build/pico/fonts/霞鹜臻楷.ttf';
const FONT='ReaderFont';
const fontData=fs.readFileSync(FONT_FILE).toString('base64');
const OUT=process.argv[3]||DIR;
const logo='data:image/jpeg;base64,'+fs.readFileSync('assets/images/apov_icons/logo-apov.JPG').toString('base64');
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();
await p.setContent('<body style="margin:0"></body>');
const [icon,card]=await p.evaluate(async({logo,FONT,fontData})=>{
  document.fonts.add(await new FontFace(FONT,`url(data:font/ttf;base64,${fontData})`).load());
  const img=new Image();img.src=logo;await img.decode();
  // 标志底色取自原图左上角。/ The logo's background colour comes from the image's top-left corner.
  const probe=document.createElement('canvas');probe.width=probe.height=1;const pc=probe.getContext('2d');pc.drawImage(img,0,0,1,1,0,0,1,1);
  const [r,g,bl]=pc.getImageData(0,0,1,1).data,bg=`rgb(${r},${g},${bl})`;
  const S=1024,ic=document.createElement('canvas');ic.width=ic.height=S;const c=ic.getContext('2d');
  const rr=S*.225;c.fillStyle=bg;c.beginPath();c.roundRect(0,0,S,S,rr);c.fill();
  // “离线阅读”两行两字居中；apov 标志小小地放在右下角。/ “离线阅读” as two centered rows of two; a small apov logo in the bottom-right corner.
  c.fillStyle='#1d1d1b';c.textAlign='center';c.textBaseline='middle';
  const px=S*.27,gap=S*.02;c.font=`400 ${px}px ${FONT}`;
  for(const [i,ch] of [...'离线阅读'].entries()){
    const x=S/2+(i%2?1:-1)*(px/2+gap/2),y=S/2+(i<2?-1:1)*(px/2+gap/2);
    c.fillText(ch,x,y);
  }
  // 原图 640×640，标志在中间一条。/ The source is 640×640 with the logo in a central band.
  const sx=110,sy=255,sw=420,sh=130,w=S*.17,h=w*sh/sw;
  c.save();c.beginPath();c.roundRect(0,0,S,S,rr);c.clip();c.drawImage(img,sx,sy,sw,sh,S-w-S*.09,S-h-S*.085,w,h);c.restore();
  const card=document.createElement('canvas');card.width=900;card.height=1200;const k=card.getContext('2d');
  k.fillStyle='#fff';k.fillRect(0,0,900,1200);
  k.shadowColor='rgba(0,0,0,.16)';k.shadowBlur=44;k.shadowOffsetY=18;
  const s=620;k.drawImage(ic,(900-s)/2,(1200-s)/2,s,s);
  return [ic.toDataURL('image/png'),card.toDataURL('image/webp',.92)];
},{logo,FONT,fontData});
fs.writeFileSync(OUT+'icon.png',Buffer.from(icon.split(',')[1],'base64'));
fs.writeFileSync(OUT+'card.webp',Buffer.from(card.split(',')[1],'base64'));
console.log('wrote',OUT+'icon.png',OUT+'card.webp');await b.close();
