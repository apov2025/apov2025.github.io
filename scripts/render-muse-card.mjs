// Render the Muse 10-inch catalog card from its refresh simulator: the 2D frame (no wood border)
// showing a fully refreshed simulated image, centered on a 900 × 1200 white card.
// Usage: serve the repository root on BASE_URL, then `node scripts/render-muse-card.mjs`.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/Users/Ke/side_projects/obook5_3d_model/node_modules/@playwright/test/index.mjs');
import {writeFile} from 'node:fs/promises';
const base=process.env.BASE_URL||'http://127.0.0.1:8790';
const image=process.env.MUSE_IMAGE||'Pearl Earring';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:2});
  await page.route('https://cloud.umami.is/**',r=>r.abort());
  await page.goto(`${base}/catalog/product/inkjoy-muse-10/`);
  await page.waitForTimeout(2500);
  await page.locator('#g-art > *').filter({hasText:''}).evaluateAll((els,image)=>els.find(e=>(e.title||e.getAttribute('aria-label')||'').includes(image)).click(),image);
  // Wait for the full refresh to finish.
  await page.waitForFunction(()=>{const t=document.querySelector('#clock').textContent.match(/([\d.]+)\s*\/\s*([\d.]+)/);return t&&+t[1]>=+t[2]&&+t[2]>0;},null,{timeout:90000});
  await page.waitForTimeout(800);
  await page.addStyleTag({content:'#mark{display:none!important}'});
  const shot=await page.locator('#simUnit .frame').screenshot();
  const card=await browser.newPage({viewport:{width:900,height:1200}});
  const data=await card.evaluate(async src=>{
    const img=new Image();img.src=src;await img.decode();
    const c=document.createElement('canvas');c.width=900;c.height=1200;const g=c.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,900,1200);
    const s=Math.min(640/img.width,860/img.height),w=img.width*s,h=img.height*s;
    g.imageSmoothingQuality='high';g.drawImage(img,(900-w)/2,(1200-h)/2,w,h);
    return c.toDataURL('image/webp',.92);
  },'data:image/png;base64,'+shot.toString('base64'));
  await writeFile('catalog/product/inkjoy-muse-10/media/card.webp',Buffer.from(data.split(',')[1],'base64'));
  console.log('wrote catalog/product/inkjoy-muse-10/media/card.webp');
}finally{await browser.close();}
