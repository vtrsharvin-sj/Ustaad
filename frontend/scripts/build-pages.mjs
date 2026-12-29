import { build, loadEnv } from 'vite';
import { copyFile, mkdir, writeFile, rm } from 'node:fs/promises';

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
for(const dir of ['ustaad-dev','.well-known']) await rm('dist/'+dir,{recursive:true,force:true});
await copyFile('.pages-data/starters.json','dist/starters.json');
await writeFile('dist/.nojekyll','');
await writeFile('dist/CNAME','sharvin.dev\n');
await copyFile('dist/index.html','dist/404.html');
for (const path of ['onboarding','learn','projects','projects/open','playground','concept-lab','achievements','settings','certificate','about','editor',
  ...Array.from({length:50},(_,i)=>'learn/l'+(i+1))]) {
  await mkdir('dist/'+path,{recursive:true});
  await copyFile('dist/index.html','dist/'+path+'/index.html');
}
