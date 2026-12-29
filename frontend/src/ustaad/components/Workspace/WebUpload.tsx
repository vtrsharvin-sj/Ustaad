import { Button, Dialog } from '../../design/components';
import { useState } from 'react';
import { Upload } from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { compileCode } from '../../../services/compilation';
import { uploadUno, webSerial } from '../../../services/webSerialUno';
import { useUstaadT } from '../../i18n/useUstaadT';

export function WebUpload() {
  const { t } = useUstaadT();
  const label = t('webUpload.title');
  const [board,setBoard] = useState<'uno'|'esp32'>('uno');
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const supported = typeof navigator !== 'undefined' && !!webSerial() && window.isSecureContext;
  async function upload() {
    const serial = webSerial();
    if (!serial) return;
    try {
      // The browser requires requestPort to run directly from the user's click.
      setBusy(true);
      setMessage('');
      const port = await serial.requestPort();
      setMessage(t('webUpload.compile', { board: board === 'uno' ? 'Arduino Uno' : 'ESP32' }));
      const files = useEditorStore.getState().files
        .filter(f=>/\.(ino|h|hpp|c|cpp)$/i.test(f.name))
        .map(({name,content})=>({name,content}));
      const result = await compileCode(files,board === 'uno' ? 'arduino:avr:uno' : 'esp32:esp32:esp32');
      if(!result.success) throw Error(result.error || result.stderr || 'Compilation failed');
      setMessage(t('webUpload.uploading', {percent:0}));
      if (board === 'esp32') {
        if (!result.images?.length) throw Error('Missing ESP32 firmware images');
        const {uploadEsp32} = await import('../../../services/webSerialEsp32');
        await uploadEsp32(port,result.images,n=>setMessage(t('webUpload.uploading', {percent:n})));
      } else {
        if (!result.hex_content) throw Error('Missing Uno firmware');
        await uploadUno(port,result.hex_content,n=>setMessage(t('webUpload.uploading', {percent:n})));
      }
      setMessage(t('webUpload.done'));
    } catch(error) {
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) setMessage(error instanceof Error ? error.message : t('webUpload.failed'));
    } finally { setBusy(false); }
  }
  return <>
    <button type="button" className="u-web-upload" aria-label={label} title={label} onClick={()=>{setMessage('');setOpen(true);}}><Upload size={16} aria-hidden="true"/><span className="u-web-upload__text">{label}</span></button>
    <Dialog open={open} title={label} description={t('webUpload.usb')} onClose={() => !busy && setOpen(false)}
      footer={<>
        <Button disabled={busy} onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
        <Button variant="primary" disabled={!supported || busy} onClick={() => void upload()}>{t('webUpload.select')}</Button>
      </>}>
      <label className="u-target-board">{t('webUpload.board')}
        <select value={board} disabled={busy} onChange={e => { setBoard(e.target.value as 'uno'|'esp32'); setMessage(''); }}>
          <option value="uno">Arduino Uno</option>
          <option value="esp32">ESP32</option>
        </select>
      </label>
      {!supported && <p>{t('webUpload.browser')}</p>}
      {message && <p role="status" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{message}</p>}
    </Dialog>
  </>;
}
