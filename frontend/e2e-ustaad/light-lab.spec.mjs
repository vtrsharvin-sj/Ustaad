import { firefox, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { seed } from './a11y.spec.mjs';
import fs from 'node:fs';
import path from 'node:path';

export default async function lightLab({ chromium, config }) {
  const errors = [];
  const output = process.env.USTAAD_PREVIEWS;
  if (output) fs.mkdirSync(output, { recursive:true });
  for (const engine of [chromium, firefox, webkit]) {
    const name = engine.name();
    const browser = await engine.launch(engine === chromium ? config.launchOptions : { headless:true });
    try {
      const page = await browser.newPage({ viewport:{width:1366,height:768}, colorScheme:'dark' });
      page.on('pageerror', e => errors.push(name+' '+e.message));
      await page.route('**/api/ustaad/tts', r => r.fulfill({status:503, body:''}));
      const capture = async (id) => {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400);
        if(output && engine === chromium) await page.screenshot({path:path.join(output,id+'.png')});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow '+id);
      };
      await page.goto(config.baseUrl+'/onboarding');
      await page.locator('.u-onb__main').waitFor();
      assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
      await capture('onboarding');
      await seed(page,config.baseUrl);
      await page.goto(config.baseUrl+'/');
      const sw = page.locator('.lab-scene');
      await sw.waitFor();
      await sw.focus();
      await page.keyboard.press('Space');
      assert.equal(await sw.getAttribute('aria-pressed'),'false');
      await page.keyboard.press('Enter');
      assert.equal(await sw.getAttribute('aria-pressed'),'true');
      await sw.evaluate(el=>el.blur());
      await page.waitForTimeout(2900);
      await capture('dashboard');
      await page.emulateMedia({reducedMotion:'reduce'});
      assert.equal(await sw.evaluate(el=>el.getAnimations({subtree:true}).length),0);
      for (const [id,url] of [['path','/learn'],['projects','/projects'],['settings','/settings'],['topic1','/learn/l1?step=0'],['wiring','/learn/l2?step=1'],['code','/learn/l4?step=2'],['quiz','/learn/l4?step=4']]) {
        console.log(name,id);
        await page.goto(config.baseUrl+url);
        if(url.startsWith('/learn/')){
          await page.waitForFunction(()=>window.__velxioStores?.useSimulatorStore.getState().boards.length>0);
          await page.waitForLoadState('networkidle', {timeout:12000}).catch(() => {});
          await page.waitForTimeout(1800);
        } else await page.locator('h1:visible').first().waitFor();
        await capture(id);
        if(engine!==chromium && id==='topic1') break;
      }
      await page.setViewportSize({width:360,height:800});
      if (engine === chromium) {
        await page.locator('[data-mobile-tab="tutor"]').waitFor();
        await page.getByTestId('quiz-card').first().waitFor();
      }
      await capture('mobile-topic');
      await page.goto(config.baseUrl+'/');
      await sw.waitFor();
      await capture('phone');
      await page.addStyleTag({content:'html{font-size:200% !important}'});
      await capture('zoom');
      console.log('Verified',name);
    } catch (e) {errors.push(name+' '+e.stack)}
    finally { await browser.close(); }
  }
  assert.deepEqual(errors,[]);
}
