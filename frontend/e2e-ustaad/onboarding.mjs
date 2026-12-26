// Task 5.9: complete onboarding in Tamil and English, screenshots per step, errors and overflow.
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const OUT = 'e2e-ustaad/review/phase2';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];
const VPS = [['1366', { width: 1366, height: 768 }], ['390', { width: 390, height: 844 }]];
const FLOWS = {
  ta: { card: 'தமிழ்', exp: 1, pref: 1, name: 'அன்பு', expect: { lang: 'ta-IN', auto: true, diff: 'practice' } },
  en: { card: 'English', exp: 0, pref: 0, name: 'Priya', expect: { lang: 'en-IN', auto: false, diff: 'guided' } },
};

for (const [vpName, vp] of VPS) {
  for (const theme of ['dark', 'light']) {
    for (const [flow, f] of Object.entries(FLOWS)) {
      const tag = `${flow}-${vpName}-${theme}`;
      const ctx = await browser.newContext({ viewport: vp });
      await ctx.addInitScript((t) => localStorage.setItem('velxio-theme', t), theme);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });

      await page.goto(`${config.baseUrl}/`);
      await page.waitForURL('**/onboarding');
      await page.waitForSelector('.u-onb__langs');
      await page.evaluate(() => document.fonts.ready);
      const check = async (label) => {
        const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        if (ov) problems.push(`overflow ${tag} ${label}`);
      };
      // Step 1: language
      await page.screenshot({ path: `${OUT}/onboarding-${tag}-1a-default.png` });
      await page.locator('.u-onb-opt', { hasText: f.card }).click();
      await page.waitForTimeout(350);
      await check('step1');
      await page.screenshot({ path: `${OUT}/onboarding-${tag}-1-language.png` });
      const lang = await page.evaluate(() => document.documentElement.lang);
      if (lang !== (flow === 'ta' ? 'ta' : 'en')) problems.push(`html lang ${lang} ${tag}`);
      const next = page.locator('.u-onb__nav .uc-btn--primary');
      await next.click();
      // Step 2
      await page.locator('input[name=onb-experience]').nth(f.exp).check({ force: true });
      await page.waitForTimeout(350);
      await check('step2');
      await page.screenshot({ path: `${OUT}/onboarding-${tag}-2-experience.png` });
      await next.click();
      // Step 3
      await page.locator('input[name=onb-preference]').nth(f.pref).check({ force: true });
      await page.waitForTimeout(350);
      await check('step3');
      await page.screenshot({ path: `${OUT}/onboarding-${tag}-3-preference.png` });
      await next.click();
      // Step 4
      await page.locator('.u-onb__input').fill(f.name);
      await page.waitForTimeout(350);
      await check('step4');
      await page.screenshot({ path: `${OUT}/onboarding-${tag}-4-start.png` });
      await next.click();
      await page.waitForURL('**/editor', { timeout: 20000 });
      const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1')));
      if (prefs.lang !== f.expect.lang || prefs.narration.auto !== f.expect.auto || prefs.wiringDifficulty !== f.expect.diff) {
        problems.push(`prefs ${tag} ${JSON.stringify(prefs)}`);
      }
      await ctx.close();
    }
  }
}

// Keyboard-only run: tab to a radio, arrow to change, Enter on the primary action.
{
  const ctx = await browser.newContext({ viewport: VPS[0][1] });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`kbd: ${e}`));
  await page.goto(`${config.baseUrl}/onboarding`);
  await page.waitForSelector('.u-onb__langs');
  await page.locator('input[name=onb-lang]').first().focus();
  await page.keyboard.press('ArrowDown');
  const checked = await page.evaluate(() => document.querySelector('input[name=onb-lang]:checked')?.value);
  if (checked !== 'hi-IN') problems.push(`arrow key selection gave ${checked}`);
  await page.screenshot({ path: `${OUT}/onboarding-keyboard-focus.png` });
  await ctx.close();
}

// Reduced motion
{
  const ctx = await browser.newContext({ viewport: VPS[0][1], reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(`${config.baseUrl}/onboarding`);
  await page.waitForSelector('.u-onb__langs');
  const anim = await page.evaluate(() => getComputedStyle(document.querySelector('.u-onb__led')).animationName);
  if (anim !== 'none') problems.push(`reduced motion LED animation still ${anim}`);
  await ctx.close();
}

await browser.close();
console.log(errors.length ? errors : 'no page/console errors');
console.log(problems.length ? problems : 'no problems');
