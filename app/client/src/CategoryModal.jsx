import { useState } from 'react';
import { api } from './api.js';

// Pop-up where the owner adds, renames and deletes menu categories.
export default function CategoryModal({ categories, items, onChange, onClose, fail }) {
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState(null); // { _id, name }
  const [error, setError] = useState('');

  async function run(url, method, body) {
    try {
      await api(url, { method, body });
      setError('');
      await onChange();
      return true;
    } catch (e) {
      if (e.status === 401) fail(e); else setError(e.message);
      return false;
    }
  }
  const add = async (e) => {
    e.preventDefault();
    if (await run('/categories', 'POST', { name })) setName('');
  };
  const rename = async (e) => {
    e.preventDefault();
    if (await run(`/categories/${renaming._id}`, 'PATCH', { name: renaming.name })) setRenaming(null);
  };

  return (
    <div className="modal" onClick={onClose} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="history" role="dialog" aria-label="Menu categories" onClick={(e) => e.stopPropagation()}>
        <header>
          <div><h3>Menu categories</h3><span>Customers see these as buttons above the menu.</span></div>
          <button className="x" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="hlist">
          <form className="catrow add" onSubmit={add}>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category, e.g. Pizza" aria-label="New category name" maxLength={30} required />
            <button className="primary">+ Add</button>
          </form>
          {error && <p className="error" role="alert">{error}</p>}
          {categories.map((c) => {
            const count = items.filter((i) => i.category === c.name).length;
            return renaming?._id === c._id ? (
              <form className="catrow" key={c._id} onSubmit={rename}>
                <input value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} aria-label={`New name for ${c.name}`} maxLength={30} required autoFocus />
                <button className="primary">Save</button>
                <button type="button" onClick={() => setRenaming(null)}>Cancel</button>
              </form>
            ) : (
              <div className="catrow" key={c._id}>
                <span>{c.name}<small>{count} item{count === 1 ? '' : 's'}</small></span>
                <button onClick={() => { setRenaming({ _id: c._id, name: c.name }); setError(''); }} aria-label={`Rename ${c.name}`}>Rename</button>
                <button className="danger" aria-label={`Delete ${c.name}`} onClick={() => confirm(`Delete the category ${c.name}?`) && run(`/categories/${c._id}`, 'DELETE')}>Delete</button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
