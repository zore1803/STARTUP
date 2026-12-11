import { useEffect, useRef, useState } from 'react';
import { api, photoUrl, onOrderChange } from './api.js';

let audio;
const unlock = () => { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); };
function ding() {
  if (audio?.state !== 'running' || localStorage.getItem('kitchenMuted') === '1') return;
  [988, 1319].forEach((pitch, i) => {
    const at = audio.currentTime + i * 0.18;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.35, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.5);
  });
}

// The kitchen screen: only orders being prepared, oldest first. No prices or phone numbers.
export default function Kitchen({ settings }) {
  // Kept apart from the admin login, so both can be open in one browser.
  const [token, setToken] = useState(() => localStorage.getItem('kitchenToken') || '');
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const seen = useRef(null);
  const [menu, setMenu] = useState([]);
  const [now, setNow] = useState(Date.now);
  const [muted, setMuted] = useState(() => localStorage.getItem('kitchenMuted') === '1');
  // Items the cook has ticked off, kept if the page is refreshed.
  const [ticked, setTicked] = useState(() => { try { return JSON.parse(localStorage.getItem('kitchenTicks')) || {}; } catch { return {}; } });
  // Orders marked ready wait a few seconds before being sent, so a wrong tap can be undone.
  const [leaving, setLeaving] = useState({});
  const timers = useRef({});
  const [view, setView] = useState('all');
  const [served, setServed] = useState(0); // orders finished since this screen was opened

  const logout = () => { localStorage.removeItem('kitchenToken'); setToken(''); setOrders(null); seen.current = null; };
  const fail = (e) => (e.status === 401 ? logout() : setError(e.message));
  const load = () => api('/kitchen/orders', { token }).then((list) => {
    if (seen.current && list.some((o) => !seen.current.has(o._id))) ding();
    seen.current = new Set(list.map((o) => o._id));
    setOrders(list);
    setError('');
  }).catch(fail);

  useEffect(() => {
    if (!token) return;
    load();
    const stop = onOrderChange(load);
    const timer = setInterval(load, 4000); // backup if the live connection drops
    return () => { stop(); clearInterval(timer); };
  }, [token]);

  useEffect(() => {
    window.addEventListener('pointerdown', unlock);
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => { api('/menu').then(setMenu).catch(() => {}); }, []);
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(clock);
  }, []);

  async function login(e) {
    e.preventDefault();
    try {
      const res = await api('/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      localStorage.setItem('kitchenToken', res.token);
      setError('');
      setToken(res.token);
    } catch (err) { setError(err.message); }
  }

  const forget = (id) => setLeaving((l) => { const { [id]: gone, ...rest } = l; return rest; });
  const send = async (id) => {
    try { await api(`/kitchen/orders/${id}/ready`, { method: 'PATCH', token }); setServed((n) => n + 1); await load(); } catch (e) { fail(e); }
    forget(id);
  };
  const ready = (id) => {
    setLeaving((l) => ({ ...l, [id]: true }));
    timers.current[id] = setTimeout(() => send(id), 5000);
  };
  const undo = (id) => { clearTimeout(timers.current[id]); forget(id); };
  const tick = (key) => setTicked((t) => {
    const next = { ...t, [key]: !t[key] };
    localStorage.setItem('kitchenTicks', JSON.stringify(next));
    return next;
  });
  // Ticking the last item marks the whole order ready; unticking takes it back.
  const tickItem = (order, key) => {
    const complete = order.lines.every((l, i) => {
      const k = `${order._id}:${i}`;
      return k === key ? !ticked[k] : ticked[k];
    });
    tick(key);
    if (complete && !leaving[order._id]) ready(order._id);
    else if (!complete && leaving[order._id]) undo(order._id);
  };
  const sound = () => {
    localStorage.setItem('kitchenMuted', muted ? '0' : '1');
    setMuted(!muted);
    if (muted) { unlock(); setTimeout(ding, 100); }
  };
  const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());

  if (!token) {
    return (
      <div className="login">
        <form className="card" onSubmit={login}>
          <h2>{settings.cafeName}</h2>
          <p className="label">Kitchen login</p><br />
          <input name="email" type="email" placeholder="Email" aria-label="Email" required />
          <input name="password" type="password" placeholder="Password" aria-label="Password" required />
          {error && <p className="error">{error}</p>}
          <button className="btn wide">Log in</button>
        </form>
      </div>
    );
  }

  const seconds = (o) => Math.max(0, Math.floor((now - new Date(o.createdAt)) / 1000));
  const age = (o) => {
    const t = seconds(o);
    return t >= 3600 ? `${Math.floor(t / 3600)}h ${Math.floor((t % 3600) / 60)}m` : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };
  const urgency = (o) => (seconds(o) >= 900 ? 'late' : seconds(o) >= 480 ? 'soon' : 'fresh');
  const picture = (name) => photoUrl(menu.find((m) => m.name === name)?.image);
  const list = orders || [];
  const late = list.filter((o) => urgency(o) === 'late').length;
  const kinds = { all: () => true, table: (o) => o.table !== 'Takeaway', takeaway: (o) => o.table === 'Takeaway' };
  const visible = list.filter(kinds[view]);

  return (
    <div className="kitchen">
      <header>
        <div className="ktitle">
          <h1>Kitchen</h1>
          <span>{settings.cafeName}</span>
        </div>
        <div className="kstats">
          <div><b>{list.length}</b><span>to prepare</span></div>
          <div className={late ? 'bad' : ''}><b>{late}</b><span>late</span></div>
          <div className="good"><b>{served}</b><span>done</span></div>
          <div><b>{new Date(now).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</b><span>time now</span></div>
        </div>
        <div className="kbtns">
          <button onClick={sound} aria-pressed={!muted}>{muted ? '🔕 Sound off' : '🔔 Sound on'}</button>
          <button onClick={fullScreen}>⛶ Full screen</button>
          <button onClick={logout}>Log out</button>
        </div>
      </header>
      {error && <p className="error">{error}</p>}
      <div className="ktabs">
        {[['all', 'All orders'], ['table', 'Dine-in'], ['takeaway', 'Takeaway']].map(([key, name]) => (
          <button key={key} className={view === key ? 'on' : ''} aria-pressed={view === key} onClick={() => setView(key)}>{name}<em>{list.filter(kinds[key]).length}</em></button>
        ))}
      </div>
      <div className="kmain">
      {!orders && <p className="kempty">Loading orders…</p>}
      {orders?.length === 0 && <div className="kempty"><span>👨‍🍳</span><b>All caught up!</b>New orders appear here as soon as they are started.</div>}
      {list.length > 0 && !visible.length && <p className="kempty">No orders of this type right now.</p>}
      <div className="tickets">
        {visible.map((o) => {
          const done = o.lines.filter((l, i) => ticked[`${o._id}:${i}`]).length;
          return (
            <article className={`ticket ${urgency(o)}`} key={o._id}>
              {o._id === list[0]._id && <div className="kfirst">★ Cook this first</div>}
              <div className="thead">
                <div><b>{o.table}</b><span>Order #{o.number}</span></div>
                <time>⏱ {age(o)}</time>
              </div>
              <div className="tprogress" aria-label={`${done} of ${o.lines.length} items done`}><i style={{ width: `${(done / o.lines.length) * 100}%` }} /></div>
              <ul>
                {o.lines.map((l, i) => {
                  const key = `${o._id}:${i}`;
                  return (
                    <li key={key}>
                      <button className={ticked[key] ? 'done' : ''} aria-pressed={!!ticked[key]} onClick={() => tickItem(o, key)}>
                        <img src={picture(l.name)} alt="" />
                        <span className="kname">
                          <span><b>{l.qty} ×</b> {l.name}</span>
                          {l.addons?.map((a) => <em className="kadd" key={a}>+ {a}</em>)}
                          {l.note && <em className="knote">⚠ {l.note}</em>}
                        </span>
                        <span className="kcheck" aria-hidden="true">✓</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {leaving[o._id]
                ? <button className="kundo" onClick={() => undo(o._id)}>Marked ready · Tap to undo</button>
                : <button className={'kready' + (done === o.lines.length ? ' all' : '')} onClick={() => ready(o._id)}>✓ Order ready</button>}
            </article>
          );
        })}
      </div>
      </div>
    </div>
  );
}
