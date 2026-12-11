import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api } from './api.js';

export function QrCodes({ cafeName }) {
  const [tables, setTables] = useState(() => Number(localStorage.getItem('tables')) || 6);
  const [base, setBase] = useState(() => (location.hostname === 'localhost' && __LAN_URL__) || location.origin);
  const [codes, setCodes] = useState([]);
  const [keys, setKeys] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/table-keys').then(setKeys).catch(() => setError('Restart the app to create secure QR codes.')); }, []);
  const link = (i) => `${base.replace(/\/$/, '')}/?table=${i + 1}&key=${keys[i]}#menu`;

  useEffect(() => {
    localStorage.setItem('tables', tables);
    if (!keys) return;
    let stale = false;
    Promise.all(Array.from({ length: tables }, (_, i) =>
      QRCode.toDataURL(link(i), { width: 320, margin: 1 })))
      .then((list) => !stale && setCodes(list));
    return () => { stale = true; };
  }, [tables, base, keys]);

  return (
    <>
      <div className="cols no-print"><div className="card add-form">
        <label className="label">Website address<input value={base} onChange={(e) => setBase(e.target.value)} /></label>
        <label className="label">Number of tables<input type="number" min="1" max="50" value={tables} onChange={(e) => setTables(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} /></label>
        <button className="btn" onClick={() => print()}>Print codes</button>
      </div></div>
      {base.includes('localhost') && <p className="label no-print"><br />These point to “localhost”, so phones can't open them. Start the app with “npm run demo” to scan them over your Wi-Fi.</p>}
      {__LAN_URL__ && base === __LAN_URL__ && <p className="label no-print"><br />Wi-Fi demo: these work for phones on the same Wi-Fi as this computer. Don't print them for real tables, as the address can change.</p>}
      {error && <p className="error">{error}</p>}
      <div className="cols"><div className="grid">
        {codes.map((src, i) => (
          <div className="card qr" key={i}>
            <b>{cafeName}</b>
            <img src={src} alt={`QR code for table ${i + 1}`} />
            <b>Table {i + 1}</b><div className="label">Scan to order</div>
            {keys && <a className="label no-print" href={link(i)} target="_blank" rel="noreferrer">Open link ↗</a>}
          </div>
        ))}
      </div></div>
    </>
  );
}
