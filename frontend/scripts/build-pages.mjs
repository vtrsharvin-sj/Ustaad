import { build, loadEnv } from 'vite';
import { copyFile, mkdir, readFile, writeFile, rm } from 'node:fs/promises';

const base = '/';
const server = process.env.VITE_API_BASE || loadEnv('pages', process.cwd(), 'VITE_').VITE_API_BASE || '';
if (server && !/^https:\/\/[^/]+\/api$/.test(server)) throw Error('Use https://your-server/api');
await build({
  base, mode:'pages',
  plugins:[{
    name: 'ustaad-cloudflare-analytics',
    transformIndexHtml() {
      return [{
        tag: 'script',
        injectTo: 'body',
        attrs: {
          type: 'module',
          src: 'https://static.cloudflareinsights.com/beacon.min.js',
          'data-cf-beacon': JSON.stringify({ token: 'f8b8067cac204f6aa8cb82e02b7cb3a9' }),
        },
      }];
    },
  }, {
    name:'public-asset-paths',
    renderChunk(code){
      return code.replace(/(["'\x60])\/(boards|component-svgs|components|bus-chips|examples-thumbs|firmware|fonts|monaco|wasm)\//g,'$1'+base+'$2/');
    }
  }]
});
// copy-monaco.mjs creates a .gitignore in public/monaco. Do not carry it into
// the Pages artifact, where it would silently exclude the editor from Git.
await rm('dist/monaco/.gitignore', { force: true });
await readFile('dist/monaco/vs/loader.js');
await readFile('dist/monaco/vs/editor/editor.main.js');
for(const dir of ['ustaad-dev','.well-known']) await rm('dist/'+dir,{recursive:true,force:true});
await copyFile('.pages-data/starters.json','dist/starters.json');
await writeFile('dist/.nojekyll','');
const origin = 'https://sharvin.dev';
await writeFile('dist/CNAME', new URL(origin).hostname + '\n');
await copyFile('dist/index.html','dist/404.html');
const publicRoutes = ['learn', 'playground', 'concept-lab', 'about', 'editor', 'examples', 'tools/image-to-code'];
const pages = [...publicRoutes, 'onboarding', 'projects', 'projects/open', 'achievements', 'settings', 'certificate',
  ...Array.from({length:50},(_,i)=>'learn/l'+(i+1))];
// Social crawlers read this HTML before React starts. Give each entry its own share URL.
const index = await readFile('dist/index.html', 'utf8');
for (const path of pages) {
  await mkdir('dist/'+path,{recursive:true});
  const html = index.replace('property="og:url" content="' + origin + '/"',
    'property="og:url" content="' + origin + '/' + path + '/"');
  await writeFile('dist/'+path+'/index.html', html);
}
// The upstream public directory includes a sitemap for a different site.
const urls = ['/', ...publicRoutes.map(path => '/' + path + '/')];
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`);
await writeFile('dist/sitemap.xml', [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map(path => `  <url><loc>${origin}${path}</loc></url>`),
  '</urlset>', ''
].join('\n'));
