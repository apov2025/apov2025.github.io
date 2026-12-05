// SPDX-License-Identifier: Apache-2.0
// 中英文切换：固件页和装了固件模拟器的设备页共用。带 data-zh 的元素换成中文，<html lang> 跟着改（embed.js 据此更新动态文字）。
// Chinese / English switch, shared by the firmware page and the device pages with the firmware simulator.
// Elements with data-zh switch to Chinese and <html lang> follows (embed.js updates its dynamic text from it).
const all=s=>[...document.querySelectorAll(s)];
let language='en';try{if(localStorage.getItem('catalog-language')==='zh-CN')language='zh-CN';}catch{}
const translations=all('[data-zh]').map(el=>({el,en:el.innerHTML,zh:el.dataset.zh}));
function applyLanguage(){
  const zh=language==='zh-CN';
  document.documentElement.lang=language;
  for(const {el,en,zh:cn} of translations)el.innerHTML=zh?cn:en;
  for(const el of all('[data-zh-alt]')){el.dataset.enAlt??=el.alt;el.alt=zh?el.dataset.zhAlt:el.dataset.enAlt;}
  for(const el of all('[data-zh-aria-label]')){el.dataset.enAriaLabel??=el.getAttribute('aria-label');el.setAttribute('aria-label',zh?el.dataset.zhAriaLabel:el.dataset.enAriaLabel);}
  all('[data-language]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.language===language)));
}
all('[data-language]').forEach(b=>b.addEventListener('click',()=>{language=b.dataset.language;try{localStorage.setItem('catalog-language',language);}catch{}applyLanguage();}));
applyLanguage();
