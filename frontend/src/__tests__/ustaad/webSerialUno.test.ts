import { describe, expect, it } from 'vitest';
import { parseUnoHex, uploadUno } from '../../services/webSerialUno';

describe('Uno Web Serial upload', () => {
  it('validates checksums and pads application pages', () => {
    const bytes = parseUnoHex(':020000000102FB\n:00000001FF');
    expect(bytes.length).toBe(128);
    expect([...bytes.slice(0,3)]).toEqual([1,2,255]);
    expect(()=>parseUnoHex(':020000000102FA\n:00000001FF')).toThrow();
    expect(()=>parseUnoHex(':020000000102FB')).toThrow();
  });
  it('sends a complete STK500 page and closes the port', async () => {
    let controller: ReadableStreamDefaultController<Uint8Array>;
    const commands: number[] = [];
    let closed = false;
    const port = {
      open: async () => {}, close: async () => {closed=true;}, setSignals: async () => {},
      readable: new ReadableStream<Uint8Array>({start(c){controller=c;}}),
      writable: new WritableStream<Uint8Array>({write(data){commands.push(data[0]);controller.enqueue(Uint8Array.of(0x14,0x10));}}),
    };
    await uploadUno(port,':020000000102FB\n:00000001FF',()=>{});
    expect(commands).toEqual([0x30,0x50,0x55,0x64,0x51]);
    expect(closed).toBe(true);
  });
});
