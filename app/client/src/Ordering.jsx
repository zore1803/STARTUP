import { useEffect, useState } from 'react';
import { api, rupees, photoUrl, extras, onOrderChange } from './api.js';

// Name and phone are remembered on the customer's own phone for next time.
export const saved = () => { try { return JSON.parse(localStorage.getItem('guest')) || {}; } catch { return {}; } };

const allOptions = (item) => (item.options || []).flatMap((g) => g.options);
export const unitPrice = (item, ids = []) => item.price + allOptions(item).filter((o) => ids.includes(o._id)).reduce((s, o) => s + o.price, 0);
const optionNames = (item, ids = []) => allOptions(item).filter((o) => ids.includes(o._id)).map((o) => o.name);
const defaults = (item) => allOptions(item).filter((o) => o.isDefault && o.available).map((o) => o._id);
const limits = (g) => {
  const open = g.options.filter((o) => o.available).length;
  return { least: Math.min(open, g.required ? Math.max(1, g.min) : g.min), most: g.type === 'single' ? 1 : g.max || g.options.length };
};
// The first group still waiting for a choice, if any.
const missing = (item, ids) => (item.options || []).find((g) => g.options.filter((o) => ids.includes(o._id)).length < limits(g).least);

// A cart can hold menu items and the "goes perfectly with" extras.
export const findProduct = (menu, id) => menu.find((m) => m._id === id)
  || menu[0]?.pairings?.filter((p) => p._id === id).map((p) => ({ ...p, pairing: true }))[0];

// The only thing a customer sees right after scanning: a card asking who they are.
export function CheckIn({ cafeName, table, done }) {
  function submit(e) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.target));
    const guest = { customer: form.customer.trim(), phone: form.phone.trim() };
    if (!guest.customer) return;
    try { localStorage.setItem('guest', JSON.stringify(guest)); sessionStorage.setItem('checkedIn', '1'); } catch { /* private browsing */ }
    done(guest);
  }
  return (
    <div className="gate">
      <form className="gatecard" onSubmit={submit}>
        <img src="/images/hero.jpg" alt="" />
        <div>
          <span className="gatetable">{table}</span>
          <h1>Welcome to {cafeName}</h1>
          <p>Tell us who you are, then pick what you like.</p>
          <label>Your name<input name="customer" defaultValue={saved().customer} required maxLength={60} autoComplete="name" /></label>
          <label>Phone number<input name="phone" type="tel" defaultValue={saved().phone} placeholder="10 digits" pattern="(\+91[\- ]?|0)?[0-9]{5}[\- ]?[0-9]{5}" required autoComplete="tel" /></label>
          <button className="btn wide">See the menu →</button>
        </div>
      </form>
    </div>
  );
}

export const Labels = ({ item }) => (item.diet ? <span className={'diet ' + item.diet.split(/[ -]/)[0].toLowerCase()}>{item.diet}</span> : null);

// Opens when a menu item is tapped: its choices, "make it a meal" extras, quantity and a note.
export function ItemSheet({ item, add, close }) {
  const [qty, setQty] = useState(1);
  const [chosen, setChosen] = useState(() => defaults(item));
  const [meal, setMeal] = useState([]);
  const [note, setNote] = useState('');

  const pick = (group, id) => setChosen((c) => {
    const inGroup = group.options.map((o) => o._id);
    if (group.type === 'single') {
      // An optional single choice can be tapped again to remove it.
      const rest = c.filter((x) => !inGroup.includes(x));
      return c.includes(id) && !group.required ? rest : [...rest, id];
    }
    if (c.includes(id)) return c.filter((x) => x !== id);
    return c.filter((x) => inGroup.includes(x)).length < limits(group).most ? [...c, id] : c;
  });

  const pairings = item.pairings || [];
  const mealTotal = pairings.filter((p) => meal.includes(p._id)).reduce((s, p) => s + p.price, 0);
  const waiting = missing(item, chosen);
  const submit = () => {
    add(item, { qty, options: chosen, note: note.trim() });
    pairings.filter((p) => meal.includes(p._id)).forEach((p) => add({ ...p, pairing: true }, { qty: 1, options: [], note: '' }));
    close();
  };

  return (
    <div className="sheetwrap" onClick={close}>
      <div className="sheet" role="dialog" aria-label={item.name} onClick={(e) => e.stopPropagation()}>
        <img src={photoUrl(item.image)} alt="" />
        <button className="sheet-x" aria-label="Close" onClick={close}>✕</button>
        <div className="sheet-body">
          <h3>{item.name}</h3>
          <p>{item.description}</p>
          <div className="facts">
            <Labels item={item} />
            {item.allergens?.length > 0 && <span className="allergens">⚠ Contains: {item.allergens.join(', ')}</span>}
          </div>

          {item.options?.map((g) => {
            const { least, most } = limits(g);
            const count = g.options.filter((o) => chosen.includes(o._id)).length;
            return (
              <fieldset className="choices" key={g._id}>
                <legend>
                  {g.name}
                  <em className={least && count < least ? 'need' : ''}>{least ? 'Required' : 'Optional'}{g.type === 'multiple' ? ` · ${least > 1 ? `at least ${least}, ` : ''}up to ${most}` : ' · choose 1'}</em>
                </legend>
                {g.options.map((o) => {
                  const on = chosen.includes(o._id);
                  const off = !o.available || (!on && g.type === 'multiple' && count >= most);
                  return (
                    <label className={'addon' + (off ? ' off' : '')} key={o._id}>
                      <input type={g.type === 'single' && g.required ? 'radio' : 'checkbox'} checked={on} disabled={off} onChange={() => pick(g, o._id)} />
                      <span>{o.name}</span>
                      <em>{!o.available ? 'Sold out' : o.price ? `+ ${rupees(o.price)}` : 'Free'}</em>
                    </label>
                  );
                })}
              </fieldset>
            );
          })}

          {pairings.length > 0 && (
            <div className="ideas">
              <h4>Make it a meal</h4>
              {pairings.map((p) => {
                const on = meal.includes(p._id);
                return (
                  <div className="idea" key={p._id}>
                    <span>{p.name}<small>{rupees(p.price)}</small></span>
                    <button type="button" className={on ? 'on' : ''} aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${p.name}`} onClick={() => setMeal((m) => (on ? m.filter((x) => x !== p._id) : [...m, p._id]))}>{on ? '✓ Added' : '+ Add'}</button>
                  </div>
                );
              })}
            </div>
          )}

          <h4>Any special request?</h4>
          <input className="note" value={note} maxLength={100} onChange={(e) => setNote(e.target.value)} placeholder="e.g. less sugar, extra hot" aria-label="Special request" />
        </div>
        <div className="sheet-foot">
          <span className="step">
            <button aria-label="Less" onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
            {qty}
            <button aria-label="More" onClick={() => setQty(Math.min(20, qty + 1))}>+</button>
          </span>
          <button className="btn" disabled={!!waiting} onClick={submit}>{waiting ? `Choose ${waiting.name.toLowerCase()}` : `Add · ${rupees(unitPrice(item, chosen) * qty + mealTotal)}`}</button>
        </div>
      </div>
    </div>
  );
}

const steps = [['new', 'Order received'], ['preparing', 'Being prepared'], ['ready', 'Ready'], ['served', 'Served']];

// Live progress of the customer's order, refreshed every few seconds.
function OrderStatus({ token, done }) {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const load = () => api(`/track/${token}`).then((o) => { setOrder(o); setError(''); }).catch((e) => setError(e.message));
    load();
    const stop = onOrderChange(load);
    const timer = setInterval(load, 4000);
    return () => { stop(); clearInterval(timer); };
  }, [token]);

  if (!order) return <><p>{error || 'Loading your order…'}</p>{error && <button className="btn wide" onClick={done}>Start a new order</button>}</>;
  const at = steps.findIndex(([k]) => k === order.status);
  return (
    <div>
      <p role="status">✓ Order <b>#{order.number}</b> placed · {order.table}</p>
      <ol className="progress">
        {steps.map(([key, label], i) => <li key={key} className={i < at ? 'past' : i === at ? 'now' : ''}>{label}</li>)}
      </ol>
      {order.lines.map((l, i) => (
        <div className="line" key={i}>
          <span>{l.qty} × {l.name}{extras(l) && <><br /><small>{extras(l)}</small></>}</span>
          <span>{rupees(l.price * l.qty)}</span>
        </div>
      ))}
      <div className="line"><b>Total (pay at the counter)</b><b>{rupees(order.total)}</b></div>
      <br />
      <button className="btn wide" onClick={done}>Order something else</button>
    </div>
  );
}

export function Cart({ menu, cart, add, change, clear, refresh, close, table, tableKey, guest, editGuest, tracking, setTracking }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lines = cart.map((c) => ({ ...c, item: findProduct(menu, c.id) })).filter((c) => c.item);
  const total = lines.reduce((sum, l) => sum + unitPrice(l.item, l.options) * l.qty, 0);
  // Suggest things from categories that are not in the order yet.
  const have = new Set(lines.map((l) => l.item.category));
  const ideas = menu.filter((m) => m.available && !have.has(m.category) && !missing(m, defaults(m))).slice(0, 3);

  async function submit(e) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.target));
    setBusy(true); setError('');
    try { localStorage.setItem('guest', JSON.stringify({ customer: form.customer, phone: form.phone })); } catch { /* private browsing */ }
    try {
      const placed = await api('/orders', { method: 'POST', body: { ...form, items: lines.map(({ id, qty, options, note, item }) => (item.pairing ? { pairing: id, qty } : { id, qty, options, note })) } });
      clear();
      setTracking(placed.track || '');
    } catch (err) { setError(err.message); refresh(); }
    setBusy(false);
  }

  return (
    <div className="drawer" onClick={close}>
      <div className="panel" role="dialog" aria-label="Your order" onClick={(e) => e.stopPropagation()}>
        <div className="row"><h2>Your order</h2><button onClick={close} aria-label="Close">✕</button></div>
        {!lines.length ? (tracking ? <OrderStatus token={tracking} done={() => { setTracking(''); close(); }} /> : <p>Your cart is empty.</p>) : (
          <form onSubmit={submit}>
            {lines.map((l) => (
              <div className="line" key={l.key}>
                <span>{l.item.name}<br /><small>{[extras({ addons: optionNames(l.item, l.options), note: l.note }), rupees(unitPrice(l.item, l.options))].filter(Boolean).join(' · ')}</small></span>
                <span className="step">
                  <button type="button" aria-label={`Remove one ${l.item.name}`} onClick={() => change(l.key, -1)}>−</button>
                  {l.qty}
                  <button type="button" aria-label={`Add one ${l.item.name}`} onClick={() => change(l.key, 1)}>+</button>
                </span>
              </div>
            ))}
            {ideas.length > 0 && (
              <div className="ideas">
                <h4>Goes well with your order</h4>
                {ideas.map((m) => (
                  <div className="idea" key={m._id}>
                    <img src={photoUrl(m.image)} alt="" />
                    <span>{m.name}<small>{rupees(m.price)}</small></span>
                    <button type="button" aria-label={`Add ${m.name}`} onClick={() => add(m, { qty: 1, options: defaults(m), note: '' })}>+ Add</button>
                  </div>
                ))}
              </div>
            )}
            <div className="line"><b>Total</b><b>{rupees(total)}</b></div>
            <br />
            {guest ? (
              <div className="whoami">
                <input type="hidden" name="customer" value={guest.customer} /><input type="hidden" name="phone" value={guest.phone} />
                <span>Ordering as <b>{guest.customer}</b><br /><small>{guest.phone}</small></span>
                <button type="button" onClick={editGuest}>Change</button>
              </div>
            ) : (<>
              <input name="customer" placeholder="Your name" defaultValue={saved().customer} required maxLength={60} />
              <input name="phone" type="tel" defaultValue={saved().phone} placeholder="Phone number (10 digits)" aria-label="Phone number" pattern="[0-9+\- ]{10,16}" required />
            </>)}
            {table
              ? <><input type="hidden" name="table" value={table} /><input type="hidden" name="key" value={tableKey} /><p className="attable">Serving to <b>{table}</b></p></>
              : <p className="attable">Takeaway order. Sitting with us? Scan the QR code on your table.</p>}
            {error && <p className="error">{error}</p>}
            <button className="btn wide" disabled={busy}>{busy ? 'Placing…' : 'Place order'}</button>
          </form>
        )}
      </div>
    </div>
  );
}
