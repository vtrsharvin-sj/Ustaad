let n;async function o(a,e){n??=fetch("/Ustaad/starters.json").then(r=>{if(!r.ok)throw new Error("Starter download failed");return r.json()});try{const r=t=>t.replace(/\r\n/g,`
`);return(await n).find(t=>t.board===a&&r(t.source)===r(e))?.hex}catch{n=void 0;return}}export{o as findStarter};
