// Render catalog card images (900 × 1200, white background) from each device's own 3D viewer,
// all straight front views. Read Pico and Metalio keep their stock colors; the concepts use a
// custom colorway, and Paper S3 shows its firmware running.
// Usage: serve the repository root on BASE_URL, then `node scripts/render-catalog-cards.mjs [id ...]`.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/Users/Ke/side_projects/obook5_3d_model/node_modules/@playwright/test/index.mjs');
import {writeFile} from 'node:fs/promises';
const base=process.env.BASE_URL||'http://127.0.0.1:8790';
const angle=[0,0,1];
const cards={
  'mindreset-read-pico':{distance:.3},
  'metalio-eink4-plus-47':{distance:.31},
  'prototype-game':{look:{caseColor:'#e7adc0',frontColor:'#f6eadd',buttonColor:'#aa4059'},distance:.34},
  'prototype':{colors:{case:'#e7ded0',front:'#e7ded0',buttons:'#c26642'},distance:.34},
  'm5stack-paper-s3':{look:{Case:'#d8643c',Front:'#f1ece3',Buttons:'#2e3b3a'}},
};
const ids=process.argv.slice(2).length?process.argv.slice(2):Object.keys(cards);
const browser=await chromium.launch({channel:'chrome',headless:true});
const frame='position:fixed;left:0;top:0;width:450px;height:600px;z-index:99;margin:0;padding:0;border:0;border-radius:0';
try{
  for(const id of ids){
    const card=cards[id];
    const page=await browser.newPage({viewport:{width:1200,height:900},deviceScaleFactor:2});
    await page.route('https://cloud.umami.is/**',r=>r.abort());
    let data;
    if(id==='m5stack-paper-s3'){
      // Loading poster: the 3D viewer exactly as it first appears (same colors, blank screen),
      // so the page shows no different image before the model loads.
      const poster=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2});
      await poster.route('https://cloud.umami.is/**',r=>r.abort());
      await poster.goto(`${base}/catalog/product/${id}/?render=poster`);
      await poster.waitForSelector('#viewer[data-viewer-state=ready]',{timeout:30000});
      const posterData=await poster.evaluate(()=>{const v=window.__paperS3.viewer;v.clear();v.setView();return document.querySelector('#model-canvas canvas').toDataURL('image/webp',.9);});
      await writeFile(`catalog/product/${id}/media/viewer.webp`,Buffer.from(posterData.split(',')[1],'base64'));
      console.log('wrote poster',await poster.evaluate(()=>{const c=document.querySelector('#model-canvas canvas');return c.width+'x'+c.height;}));
      await poster.close();
      await page.goto(`${base}/catalog/product/${id}/?render=card`);
      await page.waitForSelector('#viewer[data-viewer-state=ready]',{timeout:30000});
      await page.waitForFunction(()=>Number(document.querySelector('#viewer').dataset.frames)>10,null,{timeout:90000});
      await page.waitForTimeout(20000);
      await page.evaluate(frame=>{const v=document.querySelector('#viewer');v.style.cssText=frame;v.querySelectorAll(':scope > :not(#model-canvas)').forEach(e=>e.style.display='none');document.querySelector('#model-canvas').style.cssText='position:absolute;inset:0;width:450px;height:600px';},frame);
      await page.waitForTimeout(600);
      data=await page.evaluate(look=>{const v=window.__paperS3.viewer;v.setBackground('#ffffff');v.setView();v.setLook(look);return document.querySelector('#model-canvas canvas').toDataURL('image/webp',.92);},card.look);
    }else if(id==='prototype'){
      await page.goto(`${base}/catalog/product/prototype/`);
      data=await page.evaluate(async({card,frame,angle})=>{
        const box=document.createElement('div');box.style.cssText=frame;document.body.append(box);
        const {createViewer}=await import('/catalog/product/prototype/viewer.js?v=appearance-4');
        const v=createViewer(box);await v.load('/catalog/product/prototype/models/prototype-silver.glb?v=screen-1');
        for(const [part,color] of Object.entries(card.colors))v.setColor(part,color);
        await new Promise(r=>setTimeout(r,500));
        return v.capturePose({direction:angle,distance:card.distance,background:'#ffffff'}).toDataURL('image/webp',.92);
      },{card,frame,angle});
    }else{
      await page.goto(`${base}/catalog/product/${id}/`);
      await page.waitForSelector('#viewer[data-viewer-state=ready]',{timeout:30000});
      await page.evaluate(frame=>{const v=document.querySelector('#viewer');v.style.cssText=frame;v.querySelectorAll(':scope > :not(#model-canvas)').forEach(e=>e.style.display='none');document.querySelector('#model-canvas').style.cssText='position:absolute;inset:0;width:450px;height:600px';},frame);
      await page.waitForTimeout(600);
      data=await page.evaluate(({card,angle})=>{const v=window.__apovCustom;if(card.look)v.setLook(card.look);v.capturePose({direction:angle,distance:card.distance,background:'#ffffff'});return document.querySelector('#model-canvas canvas').toDataURL('image/webp',.92);},{card,angle});
    }
    const out=`catalog/product/${id}/media/card.webp`;
    await writeFile(out,Buffer.from(data.split(',')[1],'base64'));
    console.log('wrote',out);
    await page.close();
  }
}finally{await browser.close();}
