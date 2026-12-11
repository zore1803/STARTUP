import { useState } from 'react';
import FilterSort, { useFilterSort } from './FilterSort.jsx';
import Pager, { usePaged } from './Pager.jsx';
import { Summary } from './ManagePages.jsx';

const tabs = [['upcoming', 'Upcoming'], ['pending', 'To confirm'], ['confirmed', 'Confirmed'], ['cancelled', 'Cancelled'], ['all', 'All']];
const colour = { pending: 'amber', confirmed: 'green', cancelled: 'grey' };
const name = { pending: 'Pending', confirmed: 'Confirmed', cancelled: 'Cancelled' };

// Local calendar date as YYYY-MM-DD.
const dateKey = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const clock = (t) => {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const dayTitle = (key) => {
  const full = new Date(`${key}T00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  if (key === dateKey()) return `Today · ${full}`;
  if (key === dateKey(1)) return `Tomorrow · ${full}`;
  return full;
};

export default function ReservationList({ list, patch }) {
  const [tab, setTab] = useState('upcoming');
  const [query, setQuery] = useState('');
  const today = dateKey();
  const matches = (r, key) =>
    key === 'all' || (key === 'upcoming' ? r.date >= today && r.status !== 'cancelled' : r.status === key);

  const q = query.trim().toLowerCase();
  const when = (x) => `${x.date} ${x.time}`;
  const { apply, controls } = useFilterSort(
    [{ key: 'size', label: 'Party size', options: [['any', 'Any'], ['small', '1–2', (x) => x.guests <= 2], ['mid', '3–4', (x) => x.guests >= 3 && x.guests <= 4], ['big', '5+', (x) => x.guests >= 5]] }],
    [['soon', 'Earliest first', (a, b) => when(a).localeCompare(when(b))], ['late', 'Latest first', (a, b) => when(b).localeCompare(when(a))]],
  );
  const found = apply(list.filter((r) => matches(r, tab) && (!q || `${r.name} ${r.phone}`.toLowerCase().includes(q))));
  const { shown, pager } = usePaged(found, 8, JSON.stringify([tab, query, controls.picked, controls.sort]));
  const days = [...new Set(shown.map((r) => r.date))];

  const todays = list.filter((r) => r.date === today && r.status !== 'cancelled');
  const summary = [
    ['Bookings today', todays.length, 'blue', '📅'],
    ['Guests expected today', todays.reduce((s, r) => s + r.guests, 0), 'green', '👥'],
    ['Waiting for confirmation', list.filter((r) => r.status === 'pending' && r.date >= today).length, 'orange', '⏳'],
  ];

  return (
    <>
      <Summary items={summary} />

      <div className="card olist">
        <div className="olist-bar">
          <div className="otabs">
            {tabs.map(([key, title]) => (
              <button key={key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>
                {title}<em>{list.filter((r) => matches(r, key)).length}</em>
              </button>
            ))}
          </div>
          <div className="toolbar-right">
            <input type="search" placeholder="Search name or phone…" aria-label="Search reservations" value={query} onChange={(e) => setQuery(e.target.value)} />
            <FilterSort {...controls} />
          </div>
        </div>

        {days.map((day) => (
          <div key={day}>
            <div className="rday">{dayTitle(day)}</div>
            {shown.filter((r) => r.date === day).map((r) => (
              <div className="rrow" key={r._id}>
                <div className="rtime">{clock(r.time)}</div>
                <div className="oitem">
                  <span className="av">{r.name[0].toUpperCase()}</span>
                  <div><b>{r.name}</b><span>{r.phone}</span></div>
                </div>
                <div className="rguests">👥 {r.guests} guest{r.guests > 1 ? 's' : ''}</div>
                <span><span className={`st ${colour[r.status]}`}>● {name[r.status]}</span></span>
                <div className="ract">
                  {r.status === 'pending' && <button className="yes" onClick={() => patch(`/reservations/${r._id}`, { status: 'confirmed' })}>✓ Confirm</button>}
                  {r.status !== 'cancelled' && <button className="no" onClick={() => confirm(`Cancel the booking for ${r.name}?`) && patch(`/reservations/${r._id}`, { status: 'cancelled' })}>Cancel</button>}
                </div>
              </div>
            ))}
          </div>
        ))}
        <Pager {...pager} />
        {!shown.length && <p className="label empty">No reservations here.</p>}
      </div>
    </>
  );
}
