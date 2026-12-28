import type { CompileResult } from './compilation';

export async function uploadEsp32(port: unknown, images: NonNullable<CompileResult['images']>, progress:(n:number)=>void) {
  const {Transport, ESPLoader} = await import('esptool-js');
  const transport = new Transport(port as ConstructorParameters<typeof Transport>[0], true);
  const loader = new ESPLoader({transport, baudrate:115200});
  try {
    await loader.main();
    if (loader.chip.CHIP_NAME !== 'ESP32') throw Error('Select a standard ESP32 board.');
    await loader.writeFlash({
      fileArray:images.map(({address,data})=>({address,data:Uint8Array.from(atob(data),c=>c.charCodeAt(0))})),
      flashMode:'keep',flashFreq:'keep',flashSize:'keep',eraseAll:false,compress:true,
      reportProgress:(index,written,total)=>progress(Math.round((index+written/total)/images.length*100)),
    });
    await loader.after('hard_reset');
  } finally {
    await transport.disconnect().catch(()=>{});
  }
}
