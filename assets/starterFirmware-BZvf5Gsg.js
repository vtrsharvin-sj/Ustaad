let n;async function a(e,o){n??=fetch("/starters.json").then(r=>{if(!r.ok)throw new Error("Starter download failed");return r.json()});try{const r=t=>t.replace(/\r\n/g,`
`);return(await n).find(t=>t.board===e&&r(t.source)===r(o))?.hex}catch{n=void 0;return}}export{a as findStarter};
