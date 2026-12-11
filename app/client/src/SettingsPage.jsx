import { useState } from 'react';
import { api } from './api.js';

const colours = [['#5F7F5F', 'Sage'], ['#B4603A', 'Terracotta'], ['#2F5D8C', 'Ocean'], ['#8A3B5C', 'Berry'], ['#6B4FA0', 'Plum'], ['#1F7A6D', 'Teal'], ['#8B5E3C', 'Coffee'], ['#2F3437', 'Charcoal']];

export default function SettingsPage({ settings, onSettings, reload, fail }) {
  const [form, setForm] = useState({ cafeName: settings.cafeName, accent: settings.accent });
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const changed = form.cafeName !== settings.cafeName || form.accent.toLowerCase() !== settings.accent.toLowerCase();
  const set = (patch) => { setForm({ ...form, ...patch }); setSaved(false); };
  const initial = (form.cafeName.replace(/^The /, '')[0] || '?').toUpperCase();

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try { onSettings(await api('/settings', { method: 'PUT', body: form })); setSaved(true); } catch (err) { fail(err); }
    setBusy(false);
  }

  return (
    <div className="settings">
      <div className="set-col">
        <form className="card set-card" onSubmit={save}>
          <header><i aria-hidden="true">🎨</i><div><h3>Brand</h3><p>How your café looks on the website and dashboard</p></div></header>

          <label className="set-label" htmlFor="cafe-name">Café name</label>
          <input id="cafe-name" className="set-input" value={form.cafeName} maxLength={40} required onChange={(e) => set({ cafeName: e.target.value })} />
          <span className="set-hint">{form.cafeName.length}/40 characters</span>

          <span className="set-label">Brand colour</span>
          <div className="swatchgrid">
            {colours.map(([hex, name]) => {
              const on = form.accent.toLowerCase() === hex.toLowerCase();
              return (
                <button type="button" key={hex} className={on ? 'on' : ''} aria-pressed={on} onClick={() => set({ accent: hex })}>
                  <i style={{ background: hex }}>{on && '✓'}</i>{name}
                </button>
              );
            })}
            <label className="custom">
              <input type="color" value={form.accent} onChange={(e) => set({ accent: e.target.value })} />Custom
            </label>
          </div>

          <footer>
            {saved && <span className="ok" role="status">✓ Saved</span>}
            {changed && <span className="set-hint">You have unsaved changes</span>}
            <button type="button" className="btn alt" disabled={!changed} onClick={() => set({ cafeName: settings.cafeName, accent: settings.accent })}>Reset</button>
            <button className="btn" disabled={!changed || busy}>{busy ? 'Saving…' : 'Save changes'}</button>
          </footer>
        </form>

        <DemoData reload={reload} fail={fail} />
      </div>

      <div className="card set-card preview-card" style={{ '--p': form.accent }}>
        <header><i aria-hidden="true">👀</i><div><h3>Live preview</h3><p>What your customers will see</p></div></header>
        <div className="mock" aria-hidden="true">
          <div className="mock-nav">
            <span className="mock-mark">{initial}</span>
            <b>{form.cafeName || 'Your café'}</b>
            <span className="mock-btn">Book a table</span>
          </div>
          <div className="mock-hero">
            <img src="/images/hero.jpg" alt="" />
            <div><b>A little ritual.</b><em>A better day.</em><span className="mock-btn">View menu →</span></div>
          </div>
          <div className="mock-items">
            {[['flatwhite', 'Flat White', '₹210'], ['croissant', 'Croissant', '₹180']].map(([img, name, price]) => (
              <div key={img}><img src={`/images/${img}.jpg`} alt="" /><b>{name}</b><span>{price}<i>Add</i></span></div>
            ))}
          </div>
        </div>
        <a className="btn alt wide" href="/" target="_blank">Open the real website ↗</a>
      </div>
    </div>
  );
}

function DemoData({ reload, fail }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (method, done) => {
    setBusy(true); setMessage('');
    try { await api('/demo', { method }); await reload(); setMessage(done); } catch (e) { fail(e); }
    setBusy(false);
  };
  return (
    <div className="card set-card">
      <header><i aria-hidden="true">🧪</i><div><h3>Demo data</h3><p>Sample orders and bookings for showing the dashboard to a café owner</p></div></header>
      <div className="demo-row">
        <div><b>Load fresh samples</b><span>A week of orders, dated up to today</span></div>
        <button className="btn" disabled={busy} onClick={() => run('POST', '✓ Demo data loaded')}>Load</button>
      </div>
      <div className="demo-row">
        <div><b>Clear samples</b><span>Real orders are never deleted</span></div>
        <button className="btn alt danger-btn" disabled={busy} onClick={() => confirm('Remove all sample orders and bookings?') && run('DELETE', '✓ Demo data cleared')}>Clear</button>
      </div>
      {message && <p className="ok demo-msg" role="status">{message}</p>}
    </div>
  );
}
