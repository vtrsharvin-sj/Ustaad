import { useState } from 'react';
import { Upload } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { compileCode } from '../../../services/compilation';
import { uploadUno, webSerial } from '../../../services/webSerialUno';
import { useUstaadT } from '../../i18n/useUstaadT';

export function WebUpload() {
  const {lng} = useUstaadT();
  const label = lng.startsWith('hi') ? 'Uno पर अपलोड' : lng.startsWith('ta') ? 'Unoக்கு பதிவேற்று' : 'Upload to Uno';
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const supported = typeof navigator !== 'undefined' && !!webSerial() && window.isSecureContext;
  async function upload() {
    const serial = webSerial();
    if (!serial) return;
    try {
      // The browser requires requestPort to run directly from the user's click.
      const port = await serial.requestPort();
      setBusy(true); setMessage('Compiling for Arduino Uno…');
      const files = useEditorStore.getState().files
        .filter(f=>/\.(ino|h|hpp|c|cpp)$/i.test(f.name))
        .map(({name,content})=>({name,content}));
      const result = await compileCode(files,'arduino:avr:uno');
      if(!result.success || !result.hex_content) throw Error(result.error || result.stderr || 'Compilation failed');
      setMessage('Uploading… 0%');
      await uploadUno(port,result.hex_content,n=>setMessage('Uploading… '+n+'%'));
      setMessage('Upload complete.');
    } catch(error) {
      setMessage(error instanceof Error ? error.message : 'Upload failed.');
    } finally { setBusy(false); }
  }
  return <>
    <button type="button" className="u-web-upload" onClick={()=>{setMessage('');setOpen(true);}}><Upload size={16}/>{label}</button>
    {open && <div className="u-upload-backdrop">
      <section role="dialog" aria-modal="true" aria-label={label} className="u-upload-dialog">
        <h2>{label}</h2>
        <p>Connect an Arduino Uno with the standard Optiboot bootloader using USB. Uploading replaces the sketch on the selected board.</p>
        {!supported && <p>Use Chrome or Edge on a desktop over HTTPS to access Web Serial.</p>}
        {message && <p role="status" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{message}</p>}
        <div className="u-upload-actions">
          <button disabled={busy} onClick={()=>setOpen(false)}>Close</button>
          <button disabled={!supported || busy} onClick={()=>void upload()}>Select port and upload</button>
        </div>
      </section>
    </div>}
  </>;
}
