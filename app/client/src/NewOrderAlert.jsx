import { useEffect, useRef, useState } from 'react';
import { rupees, extras } from './api.js';

// Browsers only allow sound after the person has clicked or tapped the page once.
let audio;
const unlock = () => {
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
};

function chime() {
  if (audio?.state !== 'running') return;
  [880, 1175, 1568].forEach((pitch, i) => {
    const at = audio.currentTime + i * 0.16;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.3, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.45);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.45);
  });
}

export default function NewOrderAlert({ orders, loaded, onView }) {
  const seen = useRef(null);
  const [fresh, setFresh] = useState([]);
  const [muted, setMuted] = useState(() => localStorage.getItem('muted') === '1');

  useEffect(() => {
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    // Orders already there when the dashboard opens are not announced.
    if (!seen.current) { seen.current = new Set(orders.map((o) => o._id)); return; }
    const added = orders.filter((o) => o.status === 'new' && !seen.current.has(o._id));
    orders.forEach((o) => seen.current.add(o._id));
    if (!added.length) return;
    setFresh((list) => [...added, ...list].slice(0, 3));
    if (!muted) chime();
  }, [orders, loaded, muted]);

  const dismiss = (id) => setFresh((list) => list.filter((o) => o._id !== id));
  const toggle = () => { localStorage.setItem('muted', muted ? '0' : '1'); setMuted(!muted); if (muted) { unlock(); setTimeout(chime, 100); } };

  return (
    <>
      <button className="soundbtn" aria-pressed={!muted} aria-label={muted ? 'Turn order sound on' : 'Turn order sound off'} title={muted ? 'Order sound is off' : 'Order sound is on'} onClick={toggle}>{muted ? '🔇' : '🔊'}</button>
      <div className="toasts" aria-live="assertive">
        {fresh.map((o) => (
          <div className="toast" key={o._id}>
            <button className="x" aria-label="Dismiss" onClick={() => dismiss(o._id)}>✕</button>
            <small>New order #{o.number}</small>
            <b>{o.table} · {o.customer}</b>
            <span>{o.lines.map((l) => `${l.qty} × ${l.name}${extras(l) ? ` (${extras(l)})` : ''}`).join(', ')}</span>
            <div><b>{rupees(o.total)}</b><button className="view" onClick={() => { dismiss(o._id); onView(); }}>View orders →</button></div>
          </div>
        ))}
      </div>
    </>
  );
}
