import { chromium } from 'playwright';
import cfg from './playwright.config.mjs';
const browser=await chromium.launch(cfg.launchOptions);
try {
 for(const viewport of [{width:1366,height:768},{width:390,height:844}]){
  const page=await browser.newPage({viewport});
  const errors=[]; const failed=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)failed.push([r.status(),new URL(r.url()).pathname]);});
  await page.goto('https://vtrsharvin-sj.github.io/Ustaad/',{waitUntil:'networkidle'});
  if(await page.getByRole('button',{name:'Skip setup'}).isVisible()) await page.getByRole('button',{name:'Skip setup'}).click();
  await page.getByRole('heading',{name:'Electronics & Arduino'}).waitFor({timeout:20000});
  await page.getByRole('button',{name:'Switch to dark theme'}).click();
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  await page.getByRole('link',{name:'Start Topic 1'}).click();
  await page.getByRole('heading',{name:'What is an LED?'}).waitFor({timeout:20000});
  console.log(JSON.stringify({viewport,overflow,errors,failed:failed.slice(0,12),url:page.url()}));
  await page.close();
 }
}finally{await browser.close();}
