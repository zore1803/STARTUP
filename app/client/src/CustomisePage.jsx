import { useEffect, useState } from 'react';
import { api, rupees, photoUrl } from './api.js';
import { FormModal } from './ManagePages.jsx';

const diets = ['', 'Vegetarian', 'Vegan', 'Contains egg', 'Non-vegetarian'];
const newOption = () => ({ name: '', price: 0, isDefault: false, available: true });
const newGroup = () => ({ name: '', type: 'single', required: false, min: 0, max: 1, options: [newOption()] });
const pairFields = [
  { name: 'name', label: 'Name', placeholder: 'e.g. Garlic Bread' },
  { name: 'price', label: 'Price (₹)', type: 'number' },
];
const draftOf = (item) => ({ diet: item.diet || '', allergens: (item.allergens || []).join(', '), options: structuredClone(item.options || []) });

// The owner builds each product's choices here: groups, options, prices and limits.
export default function CustomisePage({ menu, reload, fail }) {
  const [id, setId] = useState('');
  const item = menu.find((m) => m._id === id) || menu[0];
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState('');
  const [pairs, setPairs] = useState([]);
  const [editing, setEditing] = useState(null);

  // Reset the form only when another product is picked, not on every background refresh.
  useEffect(() => { if (item) { setDraft(draftOf(item)); setMessage(''); } }, [item?._id]);
  const loadPairs = () => api('/addons').then((l) => setPairs(l.filter((a) => a.category === 'Pairing'))).catch(fail);
  useEffect(() => { loadPairs(); }, []);

  if (!item || !draft) return <p className="label">Add a menu item first.</p>;

  const change = (fn) => { setDraft((d) => { const next = structuredClone(d); fn(next); return next; }); setMessage(''); };
  const setGroup = (g, key, value) => change((d) => { d.options[g][key] = value; });
  const setOption = (g, o, key, value) => change((d) => {
    const group = d.options[g];
    // A "pick one" group can only have one default.
    if (key === 'isDefault' && value && group.type === 'single') group.options.forEach((x) => { x.isDefault = false; });
    group.options[o][key] = value;
  });

  async function save(e) {
    e.preventDefault();
    const options = draft.options.map((g) => {
      const single = g.type === 'single';
      const min = single ? (g.required ? 1 : 0) : Math.max(g.required ? 1 : 0, Number(g.min) || 0);
      const max = single ? 1 : Math.max(min || 1, Number(g.max) || g.options.length);
      return { ...g, min, max, options: g.options.map((o) => ({ ...o, price: Number(o.price) || 0 })) };
    });
    const allergens = draft.allergens.split(',').map((a) => a.trim()).filter(Boolean);
    try {
      const saved = await api(`/menu/${item._id}`, { method: 'PATCH', body: { diet: draft.diet, allergens, options } });
      setDraft(draftOf(saved));
      setMessage('✓ Saved. Customers see this now.');
      reload();
    } catch (err) { if (err.status === 401) fail(err); else setMessage(err.message); }
  }

  const run = async (url, method, body) => {
    try { await api(url, { method, body }); await loadPairs(); return true; } catch (e) { fail(e); return false; }
  };

  return (
    <div className="custom">
      <div className="card picker" aria-label="Products">
        {menu.map((m) => (
          <button key={m._id} className={m._id === item._id ? 'on' : ''} aria-pressed={m._id === item._id} onClick={() => setId(m._id)}>
            <img src={photoUrl(m.image)} alt="" /><span>{m.name}<small>{m.options?.length || 0} group{m.options?.length === 1 ? '' : 's'}</small></span>
          </button>
        ))}
      </div>

      <form className="editor" onSubmit={save}>
        <div className="card">
          <h3>{item.name} · {rupees(item.price)}</h3>
          <div className="fields two">
            <label>Dietary label<select value={draft.diet} onChange={(e) => change((d) => { d.diet = e.target.value; })}>{diets.map((x) => <option key={x} value={x}>{x || 'None'}</option>)}</select></label>
            <label>Allergens (separate with commas)<input value={draft.allergens} placeholder="Milk, Gluten, Nuts" onChange={(e) => change((d) => { d.allergens = e.target.value; })} /></label>
          </div>
        </div>

        {draft.options.map((group, g) => (
          <fieldset className="card group" key={group._id || g}>
            <div className="fields">
              <label>Group name<input value={group.name} required maxLength={40} placeholder="Size, Milk, Toppings…" onChange={(e) => setGroup(g, 'name', e.target.value)} /></label>
              <label>Selection<select value={group.type} onChange={(e) => setGroup(g, 'type', e.target.value)}><option value="single">Pick one</option><option value="multiple">Pick several</option></select></label>
              {group.type === 'multiple' && <>
                <label>Minimum<input type="number" min="0" max="20" value={group.min} onChange={(e) => setGroup(g, 'min', e.target.value)} /></label>
                <label>Maximum<input type="number" min="1" max="20" value={group.max} onChange={(e) => setGroup(g, 'max', e.target.value)} /></label>
              </>}
              <label className="tick"><input type="checkbox" checked={group.required} onChange={(e) => setGroup(g, 'required', e.target.checked)} />Required</label>
              <button type="button" className="danger" onClick={() => change((d) => { d.options.splice(g, 1); })}>Remove group</button>
            </div>
            <div className="opt head" aria-hidden="true"><span>Option</span><span>Extra ₹</span><span>Default</span><span>In stock</span><span /></div>
            {group.options.map((o, i) => (
              <div className="opt" key={o._id || i}>
                <input aria-label="Option name" value={o.name} required maxLength={40} placeholder="e.g. Large" onChange={(e) => setOption(g, i, 'name', e.target.value)} />
                <input aria-label="Extra price" type="number" min="0" max="10000" value={o.price} onChange={(e) => setOption(g, i, 'price', e.target.value)} />
                <input aria-label={`${o.name} selected by default`} type="checkbox" checked={o.isDefault} onChange={(e) => setOption(g, i, 'isDefault', e.target.checked)} />
                <input aria-label={`${o.name} in stock`} type="checkbox" checked={o.available} onChange={(e) => setOption(g, i, 'available', e.target.checked)} />
                <button type="button" aria-label={`Remove ${o.name}`} disabled={group.options.length === 1} onClick={() => change((d) => { d.options[g].options.splice(i, 1); })}>✕</button>
              </div>
            ))}
            <button type="button" className="more" onClick={() => change((d) => { d.options[g].options.push(newOption()); })}>+ Add option</button>
          </fieldset>
        ))}

        <div className="savebar">
          <button type="button" className="more" onClick={() => change((d) => { d.options.push(newGroup()); })}>+ Add group</button>
          <span role="status">{message}</span>
          <button className="btn">Save changes</button>
        </div>
      </form>

      <section className="card pairs">
        <header><div><h3>Goes perfectly with</h3><p className="label">Suggested with every product.</p></div><button type="button" className="more" onClick={() => setEditing({})}>+ Add</button></header>
        {pairs.map((p) => (
          <div className="pairrow" key={p._id}>
            <span>{p.name}</span><b>{rupees(p.price)}</b>
            <label><input type="checkbox" checked={p.available !== false} onChange={(e) => run(`/addons/${p._id}`, 'PATCH', { available: e.target.checked })} />In stock</label>
            <button onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>Edit</button>
            <button aria-label={`Delete ${p.name}`} onClick={() => confirm(`Delete ${p.name}?`) && run(`/addons/${p._id}`, 'DELETE')}>Delete</button>
          </div>
        ))}
      </section>
      {editing && <FormModal title={editing._id ? `Edit ${editing.name}` : 'New suggestion'} fields={pairFields} initial={editing} onClose={() => setEditing(null)}
        onSave={(body) => (editing._id ? run(`/addons/${editing._id}`, 'PATCH', body) : run('/addons', 'POST', { ...body, category: 'Pairing' }))} />}
    </div>
  );
}
