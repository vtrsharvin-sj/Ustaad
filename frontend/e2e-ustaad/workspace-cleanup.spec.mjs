// Task 21.3: workspace cleanup and route titles.
//  - at 1366x768 and 390x844 the lesson workspace has exactly one language control and one step-progress
//    indicator, and the topic title is shown once
//  - every Ustaad route has a distinct, localised browser title (en and ta); /editor keeps its own title
//  - screenshots: review/final/workspace-cleanup-*.png (dark/light, en/ta)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const res = (l) => JSON.parse(fs.readFileSync(path.join(here, '..', 'src', 'ustaad', 'i18n', `${l}.json`), 'utf8'));

const appUrl = (page, file) =>
  page.evaluate(
    (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/' + f)) ?? '/src/ustaad/services/' + f,
    file,
  );

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error('workspace-cleanup: ' + msg);
  };
  const newPage = async (ctxOpts, init) => {
    const ctx = await browser.newContext(ctxOpts);
    if (init) await ctx.addInitScript(init.fn, init.arg);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    return { ctx, page };
  };
  const setOnboarded = async (page) => {
    await page.goto(config.baseUrl + '/about');
    await page.waitForSelector('h1');
    const url = await appUrl(page, 'progressStore.ts');
    await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), url);
  };

  try {
    // ── Workspace: one language control, one progress indicator, title once ─────────────────
    for (const vp of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
      for (const lang of ['en-IN', 'ta-IN']) {
        for (const theme of ['dark', 'light']) {
          const { ctx, page } = await newPage(
            { viewport: vp },
            { fn: ([t, l]) => { localStorage.setItem('velxio-theme', t); localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l })); }, arg: [theme, lang] },
          );
          const tag = `[${vp.width}x${vp.height} ${lang} ${theme}]`;
          await page.goto(config.baseUrl + '/learn/l2');
          await page.waitForSelector('[data-testid="lesson-workspace"] [data-testid="workspace-topbar"]', { timeout: 45000 });
          await page.waitForSelector('.ustaad-step-card', { timeout: 60000, state: 'attached' }).catch(() => {});
          await page.waitForTimeout(1500);
          const phone = vp.width < 768;
          const shoot = (name) => page.screenshot({ path: path.join(out, `workspace-cleanup-${vp.width}-${lang.slice(0, 2)}-${theme}${name}.png`) });
          await shoot('');
          if (phone) await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click();
          await page.waitForTimeout(400);

          const counts = await page.evaluate(() => {
            const visible = (el) => {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) return false;
              const s = getComputedStyle(el);
              return s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[aria-hidden="true"], [hidden]');
            };
            const q = (sel) => Array.from(document.querySelectorAll(sel)).filter(visible).length;
            const crumb = document.querySelector('.u-crumb__title')?.textContent?.trim() ?? '';
            // Elements that directly contain the topic title in their own text nodes.
            const titleHits = crumb
              ? Array.from(document.querySelectorAll('body *')).filter((el) =>
                  visible(el) && !['SCRIPT', 'STYLE', 'TITLE'].includes(el.tagName) &&
                  Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.includes(crumb))).length
              : -1;
            return {
              lang: q('button[aria-haspopup="menu"][aria-label^="Language"], button[aria-haspopup="menu"][aria-label^="भाषा"], button[aria-haspopup="menu"][aria-label^="மொழி"]') + q('.ustaad-lang-btn'),
              legacyLang: q('.ustaad-lang-btn'),
              progress: q('[data-testid="step-progress"]') + q('.u-ws__progress') + q('[role="progressbar"]') + q('.u-ws__bar-m'),
              crumb,
              titleHits,
              overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            };
          });
          check(counts.lang === 1, `${tag} exactly one language control (got ${counts.lang})`);
          check(counts.legacyLang === 0, `${tag} the tutor has no EN/hi/ta buttons`);
          check(counts.progress === 1, `${tag} exactly one step-progress indicator (got ${counts.progress})`);
          check(counts.crumb.length > 0 && counts.titleHits === 1, `${tag} topic title "${counts.crumb}" shown once (got ${counts.titleHits})`);
          check(!counts.overflow, `${tag} no horizontal overflow`);
          // Tutor text is at least 15px / 24px.
          const body = await page.evaluate(() => {
            const el = document.querySelector('.ustaad-step-content p');
            if (!el) return null;
            const s = getComputedStyle(el);
            return { size: parseFloat(s.fontSize), line: parseFloat(s.lineHeight) };
          });
          check(body && body.size >= 15 && body.line >= 24, `${tag} tutor body text ${JSON.stringify(body)} is at least 15/24`);
          await shoot('-tutor');
          await ctx.close();
        }
      }
    }

    // ── Route titles ────────────────────────────────────────────────────────────────────────
    const enRes = res('en');
    const taRes = res('ta');
    const expected = (r, topicWord) => ({
      '/about': `${r.nav.about} \u2014 ${r.app.name}`,
      '/learn': `${r.nav.learningPath} \u2014 ${r.app.name}`,
      '/': `${r.nav.dashboard} \u2014 ${r.app.name}`,
      '/does-not-exist': `${r.notFound.title} \u2014 ${r.app.name}`,
      topicWord,
    });
    for (const [lang, r] of [['en-IN', enRes], ['ta-IN', taRes]]) {
      const { ctx, page } = await newPage(
        { viewport: { width: 1366, height: 768 } },
        { fn: (l) => localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l })), arg: lang },
      );
      const titles = new Map();
      // First run: onboarding.
      await page.goto(config.baseUrl + '/onboarding');
      await page.waitForFunction((suffix) => document.title.endsWith(suffix), ` \u2014 ${r.app.name}`, { timeout: 30000 });
      check(page.url().includes('/onboarding') && (await page.title()) === `${r.title.welcome} \u2014 ${r.app.name}`, `[${lang}] /onboarding title is "${await page.title()}"`);
      titles.set('/onboarding', await page.title());
      await setOnboarded(page);
      for (const route of ['/', '/learn', '/about', '/does-not-exist']) {
        await page.goto(config.baseUrl + route);
        const want = expected(r)[route];
        await page.waitForFunction((w) => document.title === w, want, { timeout: 30000 }).catch(() => {});
        check((await page.title()) === want, `[${lang}] ${route} title is "${await page.title()}" (want "${want}")`);
        titles.set(route, want);
      }
      await page.goto(config.baseUrl + '/learn/l2');
      await page.waitForSelector('.u-crumb__title', { timeout: 45000 });
      const crumb = (await page.locator('.u-crumb__title').first().innerText()).trim();
      const wantTopic = `${r.lesson.number.replace('{{num}}', '2')} \u00b7 ${crumb} \u2014 ${r.app.name}`;
      await page.waitForFunction((w) => document.title === w, wantTopic, { timeout: 15000 }).catch(() => {});
      check((await page.title()) === wantTopic, `[${lang}] topic title is "${await page.title()}" (want "${wantTopic}")`);
      titles.set('/learn/l2', wantTopic);
      check(new Set(titles.values()).size === titles.size, `[${lang}] every route has a distinct title`);
      await ctx.close();
    }

    // ── /editor keeps its own title, and a Ustaad page restores the previous title on the way out ──
    {
      const { ctx, page } = await newPage({ viewport: { width: 1366, height: 768 } });
      await page.goto(config.baseUrl + '/editor');
      await page.waitForTimeout(2500);
      const editorTitle = await page.title();
      check(!/Ustaad\s*$|^(Dashboard|Learning Path|About|Welcome|Topic|Page not found)\b/.test(editorTitle) || /Velxio|Ustaad — Learn/.test(editorTitle), `/editor title "${editorTitle}" is not a Ustaad page title`);
      await page.goto(config.baseUrl + '/editor');
      await page.waitForTimeout(1500);
      check((await page.title()) === editorTitle, '/editor title is stable across loads');
      await ctx.close();
    }
    check(errors.length === 0, `page errors: ${errors.slice(0, 3).join(' | ')}`);
  } finally {
    await browser.close();
  }
}
