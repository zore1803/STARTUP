import CustomerOrders from './CustomerOrders.jsx';
import CategoryModal from './CategoryModal.jsx';
import { useEffect, useState } from 'react';
import { api, rupees, photoUrl, uploadPhoto } from './api.js';
import FilterSort, { useFilterSort } from './FilterSort.jsx';
import Pager, { usePaged } from './Pager.jsx';
import { Icon } from './shared.jsx';

const byName = (a, b) => a.name.localeCompare(b.name);

// ---------- shared pieces ----------
function useSave(reload, fail) {
  return async (path, method, body) => {
    try { await api(path, { method, body }); await reload(); return true; } catch (e) { fail(e); return false; }
  };
}

// One line icon per colour tone keeps the strip calm and consistent.
const toneIcon = {
  blue: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  green: 'M20 6 9 17l-5-5',
  orange: 'M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  pink: 'M5.6 5.6l12.8 12.8M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  purple: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
};

export function Summary({ items }) {
  return (
    <div className="mcards summary">
      {items.map(([label, value, tone]) => (
        <div className={`mcard ${tone}`} key={label}>
          <div><span className="mlabel">{label}</span><b>{value}</b></div>
          <i className="micon" aria-hidden="true"><Icon d={toneIcon[tone]} /></i>
        </div>
      ))}
    </div>
  );
}

function Toolbar({ tabs, tab, setTab, query, setQuery, placeholder, children }) {
  return (
    <div className="toolbar">
      {tabs && (
        <div className="otabs">
          {tabs.map(([key, title, count]) => <button key={key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>{title}<em>{count}</em></button>)}
        </div>
      )}
      <div className="toolbar-right">
        {setQuery && <input type="search" placeholder={placeholder} aria-label={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} />}
        {children}
      </div>
    </div>
  );
}

// Pop-up form used for both "add" and "edit".
export function FormModal({ title, fields, initial = {}, onSave, onClose }) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(initial.image ? photoUrl(initial.image) : '');
  async function submit(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    for (const f of fields) if (f.type === 'number') body[f.name] = Number(body[f.name]);
    setBusy(true);
    const saved = await onSave(body);
    setBusy(false);
    if (saved) onClose();
  }
  const choose = (e) => {
    const file = e.target.files[0];
    if (file) setPreview(URL.createObjectURL(file));
  };
  return (
    <div className="modal" onClick={onClose} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="row"><h3>{title}</h3><button type="button" onClick={onClose} aria-label="Close">✕</button></div>
        {fields.map((f, i) => (f.type === 'photo' ? (
          <label key={f.name} className="photo-pick">{f.label}
            <span className="photo-box">{preview ? <img src={preview} alt="Selected photo" /> : <span>📷 Tap to choose a photo</span>}</span>
            {preview && <span className="photo-change">Change photo</span>}
            <input name={f.name} type="file" accept="image/*" onChange={choose} />
          </label>
        ) : (
          <label key={f.name}>{f.label}
            {f.options
              ? <select name={f.name} defaultValue={initial[f.name] ?? f.options[0]}>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
              : <input name={f.name} type={f.type || 'text'} placeholder={f.placeholder} defaultValue={initial[f.name] ?? ''} required={!f.optional} min={f.type === 'number' ? (f.min ?? 0) : undefined} step={f.type === 'number' ? 'any' : undefined} autoFocus={i === 0} />}
          </label>
        )))}
        <button className="btn wide" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
    </div>
  );
}

const remove = (run, url, what) => confirm(`Delete ${what}?`) && run(url, 'DELETE');

// ---------- inventory ----------
const stockFields = [
  { name: 'name', label: 'Ingredient', placeholder: 'e.g. Oat milk' },
  { name: 'qty', label: 'In stock now', type: 'number' },
  { name: 'unit', label: 'Unit', placeholder: 'kg, L, pcs' },
  { name: 'min', label: 'Warn me when below', type: 'number' },
];
const level = (s) => (s.qty <= 0 ? 'out' : s.qty < s.min ? 'low' : 'ok');
const levelName = { out: 'Out of stock', low: 'Running low', ok: 'In stock' };
const levelTone = { out: 'red', low: 'amber', ok: 'green' };

export function Inventory({ list, reload, fail }) {
  const run = useSave(reload, fail);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // item, or {} for a new one
  const count = (key) => list.filter((s) => key === 'all' || level(s) === key).length;
  const units = [...new Set(list.map((s) => s.unit))];
  const { apply, controls } = useFilterSort(
    [{ key: 'unit', label: 'Unit', options: [['any', 'All'], ...units.map((u) => [u, u, (s) => s.unit === u])] }],
    [['default', 'Date added'], ['urgent', 'Most urgent first', (a, b) => a.qty / (a.min || 1) - b.qty / (b.min || 1)], ['name', 'Name: A to Z', byName], ['qty', 'Quantity: high to low', (a, b) => b.qty - a.qty]],
  );
  const found = apply(list.filter((s) => (tab === 'all' || level(s) === tab) && s.name.toLowerCase().includes(query.toLowerCase())));
  const { shown, start, pager } = usePaged(found, 8, JSON.stringify([tab, query, controls.picked, controls.sort]));
  const need = list.filter((s) => level(s) !== 'ok');
  const adjust = (s, by) => run(`/inventory/${s._id}`, 'PATCH', { qty: Math.max(0, Math.round((s.qty + by) * 100) / 100) });

  return (
    <>
      <Summary items={[
        ['Ingredients tracked', list.length, 'blue', '📦'],
        ['Well stocked', count('ok'), 'green', '✅'],
        ['Running low', count('low'), 'orange', '⚠️'],
        ['Out of stock', count('out'), 'pink', '⛔'],
      ]} />
      {need.length > 0 && (
        <div className="restock">
          <b>Shopping list:</b>
          {need.map((s) => <span key={s._id}>{s.name}: {Math.max(0, Math.round((s.min * 2 - s.qty) * 100) / 100)} {s.unit}</span>)}
        </div>
      )}
      <div className="card panelcard">
        <Toolbar tabs={[['all', 'All', count('all')], ['low', 'Low', count('low')], ['out', 'Out', count('out')], ['ok', 'In stock', count('ok')]]} tab={tab} setTab={setTab} query={query} setQuery={setQuery} placeholder="Search ingredients…">
          <FilterSort {...controls} />
          <button className="btn" onClick={() => setEditing({})}>+ Add ingredient</button>
        </Toolbar>
        {shown.map((s) => {
          const l = level(s);
          const full = Math.max(s.min * 2, 1);
          return (
            <div className="srow" key={s._id}>
              <div><b>{s.name}</b><span>Warn below {s.min} {s.unit}</span></div>
              <div className="gauge">
                <div className="row"><b>{s.qty} {s.unit}</b><span className={`st ${levelTone[l]}`}>● {levelName[l]}</span></div>
                <div className="bar-track"><i className={levelTone[l]} style={{ width: `${Math.min(100, (s.qty / full) * 100)}%` }} /></div>
              </div>
              <div className="stepper">
                <button aria-label={`Use 1 ${s.unit} of ${s.name}`} onClick={() => adjust(s, -1)} disabled={s.qty <= 0}>−</button>
                <button aria-label={`Add 1 ${s.unit} of ${s.name}`} onClick={() => adjust(s, 1)}>+</button>
              </div>
              <div className="acts">
                <button onClick={() => setEditing(s)}>Edit</button>
                <button className="danger" onClick={() => remove(run, `/inventory/${s._id}`, s.name)}>Delete</button>
              </div>
            </div>
          );
        })}
        <Pager {...pager} />
        {!shown.length && <p className="label empty">Nothing here.</p>}
      </div>
      {editing && <FormModal title={editing._id ? `Edit ${editing.name}` : 'Add ingredient'} fields={stockFields} initial={editing} onClose={() => setEditing(null)}
        onSave={(body) => (editing._id ? run(`/inventory/${editing._id}`, 'PATCH', body) : run('/inventory', 'POST', body))} />}
    </>
  );
}

// ---------- staff ----------
const staffFields = [
  { name: 'name', label: 'Name' },
  { name: 'role', label: 'Role', placeholder: 'Barista, Chef, Floor' },
  { name: 'shift', label: 'Shift timing', placeholder: '8 am – 4 pm', optional: true },
];

export function StaffPage({ list, reload, fail }) {
  const run = useSave(reload, fail);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const on = list.filter((p) => p.onDuty).length;
  const roles = [...new Set(list.map((p) => p.role))];
  const { apply, controls } = useFilterSort(
    [{ key: 'role', label: 'Role', options: [['any', 'All'], ...roles.map((r) => [r, r, (p) => p.role === r])] }],
    [['default', 'Date added'], ['name', 'Name: A to Z', byName], ['duty', 'On duty first', (a, b) => b.onDuty - a.onDuty]],
  );
  const found = apply(list.filter((p) => (tab === 'all' || (tab === 'on') === p.onDuty) && `${p.name} ${p.role}`.toLowerCase().includes(query.toLowerCase())));
  const { shown, start, pager } = usePaged(found, 8, JSON.stringify([tab, query, controls.picked, controls.sort]));

  return (
    <>
      <Summary items={[['Team members', list.length, 'blue', '👥'], ['On duty now', on, 'green', '🟢'], ['Off duty', list.length - on, 'orange', '🌙']]} />
      <div className="card panelcard">
        <Toolbar tabs={[['all', 'Everyone', list.length], ['on', 'On duty', on], ['off', 'Off duty', list.length - on]]} tab={tab} setTab={setTab} query={query} setQuery={setQuery} placeholder="Search staff…">
          <FilterSort {...controls} />
          <button className="btn" onClick={() => setEditing({})}>+ Add person</button>
        </Toolbar>
      </div>
      <div className="people">
        {shown.map((p, i) => (
          <div className="card person" key={p._id}>
            <span className={`face tone${i % 4}`}>{p.name[0].toUpperCase()}<i className={p.onDuty ? 'on' : ''} /></span>
            <h3>{p.name}</h3>
            <span className="role">{p.role}</span>
            <p className="label">🕒 {p.shift || 'Shift not set'}</p>
            <button className={p.onDuty ? 'clock out' : 'clock'} onClick={() => run(`/staff/${p._id}`, 'PATCH', { onDuty: !p.onDuty })}>{p.onDuty ? 'Clock out' : 'Clock in'}</button>
            <div className="acts">
              <button onClick={() => setEditing(p)}>Edit</button>
              <button className="danger" onClick={() => remove(run, `/staff/${p._id}`, p.name)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
      <Pager {...pager} />
        {!shown.length && <p className="label empty">Nobody here.</p>}
      {editing && <FormModal title={editing._id ? `Edit ${editing.name}` : 'Add person'} fields={staffFields} initial={editing} onClose={() => setEditing(null)}
        onSave={(body) => (editing._id ? run(`/staff/${editing._id}`, 'PATCH', body) : run('/staff', 'POST', body))} />}
    </>
  );
}

// ---------- customers ----------
const tier = (c) => (c.orders >= 10 ? ['VIP', 'purple'] : c.orders >= 3 ? ['Regular', 'blue'] : ['New', 'green']);

export function Customers({ list }) {
  const [viewing, setViewing] = useState(null);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const count = (key) => list.filter((c) => key === 'all' || tier(c)[0] === key).length;
  const total = list.reduce((s, c) => s + c.spent, 0);
  const top = Math.max(1, ...list.map((c) => c.spent));
  const today = (c) => new Date(c.last).toDateString() === new Date().toDateString();
  const { apply, controls } = useFilterSort(
    [
      { key: 'visit', label: 'Last order', options: [['any', 'Any time'], ['today', 'Today', today], ['earlier', 'Before today', (c) => !today(c)]] },
      { key: 'spent', label: 'Total spent', options: [['any', 'Any'], ['low', 'Under ₹2,000', (c) => c.spent < 2000], ['mid', '₹2,000–4,999', (c) => c.spent >= 2000 && c.spent < 5000], ['high', '₹5,000+', (c) => c.spent >= 5000]] },
    ],
    [['spent', 'Top spenders', (a, b) => b.spent - a.spent], ['orders', 'Most orders', (a, b) => b.orders - a.orders], ['last', 'Most recent', (a, b) => new Date(b.last) - new Date(a.last)], ['name', 'Name: A to Z', byName]],
  );
  const found = apply(list.filter((c) => (tab === 'all' || tier(c)[0] === tab) && `${c.name} ${c.phone || ''}`.toLowerCase().includes(query.toLowerCase())));
  const { shown, start, pager } = usePaged(found, 10, JSON.stringify([tab, query, controls.picked, controls.sort]));

  return (
    <>
      <Summary items={[
        ['Customers', list.length, 'blue', '🙂'],
        ['VIPs (10+ orders)', count('VIP'), 'purple', '⭐'],
        ['Total spent', rupees(total), 'green', '💰'],
        ['Average per customer', rupees(list.length ? Math.round(total / list.length) : 0), 'orange', '📈'],
      ]} />
      <div className="card panelcard">
        <Toolbar tabs={[['all', 'All', count('all')], ['VIP', 'VIP', count('VIP')], ['Regular', 'Regular', count('Regular')], ['New', 'New', count('New')]]} tab={tab} setTab={setTab} query={query} setQuery={setQuery} placeholder="Search name or phone…">
          <FilterSort {...controls} />
        </Toolbar>
        {shown.map((c, i) => {
          const [label, tone] = tier(c);
          return (
            <div className="crow click" key={c._id} role="button" tabIndex={0} onClick={() => setViewing(c)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setViewing(c); } }}>
              <span className="rank">{start + i + 1}</span>
              <div className="oitem">
                <span className={`face small tone${i % 4}`}>{c.name[0].toUpperCase()}</span>
                <div><b>{c.name}</b><span>{c.phone && `${c.phone} · `}Last order {new Date(c.last).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></div>
              </div>
              <span><span className={`st ${tone}`}>{label}</span></span>
              <div className="cnum"><b>{c.orders}</b><span>orders</span></div>
              <div className="gauge">
                <b>{rupees(c.spent)}</b>
                <div className="bar-track"><i className="green" style={{ width: `${(c.spent / top) * 100}%` }} /></div>
              </div>
            </div>
          );
        })}
        <Pager {...pager} />
        {!shown.length && <p className="label empty">Customers appear here after their first order.</p>}
      </div>
      {viewing && <CustomerOrders customer={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

// ---------- offers ----------
const offerFields = [
  { name: 'title', label: 'Offer name', placeholder: 'e.g. Happy hour' },
  { name: 'detail', label: 'What the customer gets', placeholder: '20% off cold brew, 3–5 pm' },
];

export function Offers({ list, reload, fail }) {
  const run = useSave(reload, fail);
  const [editing, setEditing] = useState(null);
  const active = list.filter((o) => o.active).length;

  return (
    <>
      <Summary items={[['All offers', list.length, 'blue', '🏷️'], ['Running now', active, 'green', '🔥'], ['Paused', list.length - active, 'orange', '⏸️']]} />
      <div className="coupons">
        {list.map((o, i) => (
          <div className={`coupon c${i % 4}` + (o.active ? '' : ' paused')} key={o._id}>
            <div className="coupon-top">
              <span className="pilltag">{o.active ? '● Active' : 'Paused'}</span>
              <h3>{o.title}</h3>
              <p>{o.detail}</p>
            </div>
            <div className="coupon-foot">
              <button className="toggle" role="switch" aria-checked={o.active} aria-label={`${o.title} active`} onClick={() => run(`/offers/${o._id}`, 'PATCH', { active: !o.active })}><i /></button>
              <div className="acts">
                <button onClick={() => setEditing(o)}>Edit</button>
                <button className="danger" onClick={() => remove(run, `/offers/${o._id}`, o.title)}>Delete</button>
              </div>
            </div>
          </div>
        ))}
        <button className="coupon new" onClick={() => setEditing({})}><b>+</b>Create new offer</button>
      </div>
      {editing && <FormModal title={editing._id ? `Edit ${editing.title}` : 'New offer'} fields={offerFields} initial={editing} onClose={() => setEditing(null)}
        onSave={(body) => (editing._id ? run(`/offers/${editing._id}`, 'PATCH', body) : run('/offers', 'POST', body))} />}
    </>
  );
}

// ---------- menu ----------
const menuFields = [
  { name: 'photo', label: 'Photo', type: 'photo' },
  { name: 'name', label: 'Item name', placeholder: 'e.g. Hazelnut Latte' },
  { name: 'description', label: 'Short description', optional: true },
  { name: 'price', label: 'Price (₹)', type: 'number', min: 1 },
  { name: 'category', label: 'Category', options: [] },
];

export function MenuPage({ list, reload, fail }) {
  const run = useSave(reload, fail);
  const [tab, setTab] = useState('All');
  const [cats, setCats] = useState([]);
  const [managing, setManaging] = useState(false);
  const loadCats = () => api('/categories').then(setCats).catch(fail);
  useEffect(() => { loadCats(); }, []);
  const categories = cats.map((c) => c.name);
  // If the open tab was renamed or deleted, go back to everything.
  useEffect(() => { if (cats.length && tab !== 'All' && !categories.includes(tab)) setTab('All'); }, [cats]);
  const [created, setCreated] = useState(null); // so a retry after a failed upload doesn't add the item twice

  async function saveItem({ photo, ...body }) {
    try {
      const id = editing._id || created;
      const item = await api(id ? `/menu/${id}` : '/menu', { method: id ? 'PATCH' : 'POST', body });
      if (!editing._id) setCreated(item._id);
      if (photo?.size) await uploadPhoto(item._id, photo);
      await reload();
      return true;
    } catch (e) {
      if (e.status === 401) fail(e); else alert(e.message);
      await reload();
      return false;
    }
  }
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const count = (c) => list.filter((i) => c === 'All' || i.category === c).length;
  const { apply, controls } = useFilterSort(
    [
      { key: 'stock', label: 'Availability', options: [['any', 'All'], ['yes', 'Available', (i) => i.available], ['no', 'Sold out', (i) => !i.available]] },
      { key: 'price', label: 'Price', options: [['any', 'Any'], ['low', 'Under ₹200', (i) => i.price < 200], ['mid', '₹200–299', (i) => i.price >= 200 && i.price < 300], ['high', '₹300+', (i) => i.price >= 300]] },
    ],
    [['default', 'Menu order'], ['cheap', 'Price: low to high', (a, b) => a.price - b.price], ['costly', 'Price: high to low', (a, b) => b.price - a.price], ['name', 'Name: A to Z', byName]],
  );
  const found = apply(list.filter((i) => (tab === 'All' || i.category === tab) && i.name.toLowerCase().includes(query.toLowerCase())));
  const { shown, start, pager } = usePaged(found, 8, JSON.stringify([tab, query, controls.picked, controls.sort]));
  const available = list.filter((i) => i.available).length;
  const average = list.length ? Math.round(list.reduce((s, i) => s + i.price, 0) / list.length) : 0;

  return (
    <>
      <Summary items={[
        ['Items on menu', list.length, 'blue', '🍽️'],
        ['Available now', available, 'green', '✅'],
        ['Sold out', list.length - available, 'pink', '⛔'],
        ['Average price', rupees(average), 'orange', '💰'],
      ]} />
      <div className="card panelcard">
        <Toolbar tabs={['All', ...categories].map((c) => [c, c, count(c)])} tab={tab} setTab={setTab} query={query} setQuery={setQuery} placeholder="Search menu…">
          <FilterSort {...controls} />
          <button className="catbtn" onClick={() => setManaging(true)}>Categories</button>
          <button className="btn" onClick={() => setEditing({})}>+ Add item</button>
        </Toolbar>
      </div>
      <div className="dishes">
        {shown.map((i) => (
          <article className={'dish' + (i.available ? '' : ' off')} key={i._id}>
            <div className="dish-photo">
              <img src={photoUrl(i.image)} alt={i.name} />
              <span className={`tag cat-${i.category.replace(/ /g, '')}`}>{i.category}</span>
              {!i.available && <span className="soldout">Sold out</span>}
            </div>
            <div className="dish-body">
              <div className="row"><h3>{i.name}</h3><b className="price-tag">{rupees(i.price)}</b></div>
              <p>{i.description || 'No description yet'}</p>
              <div className="dish-foot">
                <button className="toggle" role="switch" aria-checked={i.available} aria-label={`${i.name} available`} onClick={() => run(`/menu/${i._id}`, 'PATCH', { available: !i.available })}><i /></button>
                <span>{i.available ? 'Available' : 'Sold out'}</span>
                <button className="edit" onClick={() => setEditing(i)}>Edit</button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <Pager {...pager} />
        {!shown.length && <p className="label empty">No items match.</p>}
      {managing && <CategoryModal categories={cats} items={list} fail={fail} onClose={() => setManaging(false)} onChange={async () => { await loadCats(); await reload(); }} />}
      {editing && <FormModal title={editing._id ? `Edit ${editing.name}` : 'Add menu item'} fields={menuFields.map((f) => (f.name === 'category' ? { ...f, options: categories } : f))} initial={editing} onClose={() => { setEditing(null); setCreated(null); }} onSave={saveItem} />}
    </>
  );
}
