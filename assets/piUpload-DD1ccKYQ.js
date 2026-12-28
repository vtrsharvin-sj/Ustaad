async function c(t,o){if(o.length!==0){await t.sendAndWaitForPrompt(`
`,4e3),await t.sendAndWaitForPrompt(`mount -o remount,rw / 2>/dev/null; true
`,6e3);for(const{path:n,content:s}of o){const a=n.substring(0,n.lastIndexOf("/"));a&&await t.sendAndWaitForPrompt(`mkdir -p ${a}
`,6e3);const r=`VELXIO_${Math.random().toString(36).slice(2,10).toUpperCase()}`,d=s.replace(/\r\n/g,`
`).replace(/\r/g,`
`);t.sendSerialText(`cat > ${n} << '${r}'
`);const i=`${d}
`;for(let e=0;e<i.length;e+=256)t.sendSerialText(i.slice(e,e+256)),await new Promise(l=>setTimeout(l,25));await t.sendAndWaitForPrompt(`${r}
`,8e3),(n.endsWith(".py")||n.endsWith(".sh"))&&await t.sendAndWaitForPrompt(`chmod +x ${n}
`,5e3)}}}export{c as uploadFilesToPi};
