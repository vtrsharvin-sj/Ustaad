/** Arduino Uno (Optiboot, STK500v1) Web Serial uploader. */
interface SerialPortLike {
  open(options: {baudRate:number}): Promise<void>;
  close(): Promise<void>;
  setSignals(signals: {dataTerminalReady:boolean; requestToSend:boolean}): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}
interface SerialLike { requestPort(): Promise<SerialPortLike> }
export const webSerial = (): SerialLike | undefined =>
  (navigator as Navigator & {serial?:SerialLike}).serial;

export function parseUnoHex(hex:string): Uint8Array {
  const bytes = new Uint8Array(32256).fill(255);
  let end = false, base = 0, highest = 0;
  for (const line of hex.trim().split(/\r?\n/)) {
    if (!line.startsWith(':') || !/^:[0-9a-f]+$/i.test(line) || line.length % 2 !== 1) throw Error('Invalid HEX record');
    const row = Uint8Array.from(line.slice(1).match(/../g)!, s => parseInt(s,16));
    if (row.length < 5 || row.length !== row[0]+5 || (row.reduce((a,b)=>a+b,0)&255)!==0) throw Error('Invalid HEX checksum');
    const addr = (row[1]<<8)|row[2], type = row[3];
    if (type === 1) { end=true; break; }
    if (type === 2 || type === 4) {
      if (row[0] !== 2) throw Error('Invalid address');
      base = ((row[4]<<8)|row[5]) * (type===2 ? 16 : 65536); continue;
    }
    if (type === 3 || type === 5) continue;
    if (type !== 0 || base+addr+row[0] > bytes.length) throw Error('Firmware exceeds Uno application flash');
    bytes.set(row.slice(4,4+row[0]),base+addr);
    highest = Math.max(highest,base+addr+row[0]);
  }
  if (!end || !highest) throw Error('Incomplete firmware');
  return bytes.slice(0,Math.ceil(highest/128)*128);
}

const delay = (ms:number) => new Promise<void>(r=>setTimeout(r,ms));
export async function uploadUno(port:SerialPortLike, hex:string, progress:(n:number)=>void) {
  const image = parseUnoHex(hex);
  await port.open({baudRate:115200});
  const reader = port.readable?.getReader(), writer = port.writable?.getWriter();
  if (!reader || !writer) { await port.close(); throw Error('Serial streams unavailable'); }
  let buffered: number[] = [];
  async function command(data:number[]) {
    await writer!.write(Uint8Array.from([...data,0x20]));
    const timeout = setTimeout(()=>{ void reader!.cancel().catch(()=>{}); },2000);
    try {
      while(buffered.length<2) {
        const chunk=await reader!.read();
        if(chunk.done) throw Error('Serial connection timed out');
        buffered.push(...chunk.value);
      }
      const reply=buffered.splice(0,2);
      if(reply[0]!==0x14 || reply[1]!==0x10) throw Error('Unexpected bootloader response');
    } finally { clearTimeout(timeout); }
  }
  try {
    await port.setSignals({dataTerminalReady:false,requestToSend:false});
    await delay(100);
    await port.setSignals({dataTerminalReady:true,requestToSend:true});
    await delay(250);
    await command([0x30]);
    await command([0x50]);
    for(let offset=0;offset<image.length;offset+=128) {
      const word=offset>>1;
      await command([0x55,word&255,(word>>8)&255]);
      await command([0x64,0,128,0x46,...image.slice(offset,offset+128)]);
      progress(Math.round((offset+128)/image.length*100));
    }
    await command([0x51]);
  } finally {
    reader.releaseLock(); writer.releaseLock();
    await port.close();
  }
}
