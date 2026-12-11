import { useState } from 'react';
import { rupees, photoUrl, extras } from './api.js';
import { nextStep } from './shared.jsx';
import OrderDetails from './OrderDetails.jsx';
import FilterSort, { useFilterSort } from './FilterSort.jsx';
import Pager from './Pager.jsx';

const tabs = [['all', 'All orders'], ['new', 'New'], ['preparing', 'Preparing'], ['ready', 'Ready'], ['served', 'Completed']];
const label = { new: 'New', preparing: 'Preparing', ready: 'Ready', served: 'Completed' };
const colour = { new: 'blue', preparing: 'amber', ready: 'green', served: 'grey' };
const PER_PAGE = 10;

export default function OrdersList({ orders, menu, patch }) {
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [viewing, setViewing] = useState(null);

  const isToday = (o) => new Date(o.createdAt).toDateString() === new Date().toDateString();
  const { apply, controls } = useFilterSort(
    [
      { key: 'type', label: 'Order type', options: [['any', 'All'], ['dine', 'Dine-in', (o) => o.table !== 'Takeaway'], ['take', 'Takeaway', (o) => o.table === 'Takeaway']] },
      { key: 'date', label: 'Date', options: [['any', 'Any time'], ['today', 'Today', isToday], ['earlier', 'Before today', (o) => !isToday(o)]] },
    ],
    [['new', 'Newest first'], ['old', 'Oldest first', (a, b) => new Date(a.createdAt) - new Date(b.createdAt)], ['high', 'Amount: high to low', (a, b) => b.total - a.total], ['low', 'Amount: low to high', (a, b) => a.total - b.total]],
  );

  const q = query.trim().toLowerCase();
  const found = apply(orders.filter((o) =>
    (tab === 'all' || o.status === tab) &&
    (!q || `${o.number} ${o.customer} ${o.phone || ''} ${o.table} ${o.lines.map((l) => l.name).join(' ')}`.toLowerCase().includes(q))));
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const current = Math.min(page, pages - 1);
  const shown = found.slice(current * PER_PAGE, (current + 1) * PER_PAGE);
  const picture = (name) => photoUrl(menu.find((m) => m.name === name)?.image);
  const when = (date) => {
    const d = new Date(date);
    const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
    const day = d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return [time, day];
  };

  return (
    <div className="card olist">
      <div className="olist-bar">
        <div className="otabs">
          {tabs.map(([key, name]) => (
            <button key={key} className={tab === key ? 'on' : ''} onClick={() => { setTab(key); setPage(0); }}>
              {name}<em>{key === 'all' ? orders.length : orders.filter((o) => o.status === key).length}</em>
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <input type="search" placeholder="Search name, order or item…" aria-label="Search all orders" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
          <FilterSort {...controls} onChange={() => setPage(0)} />
        </div>
      </div>

      <div className="orow ohead" aria-hidden="true"><span>Order</span><span>Customer</span><span>Total</span><span>Status</span><span /></div>
      {shown.map((o) => {
        const [time, day] = when(o.createdAt);
        return (
          <div className="orow" key={o._id} tabIndex={0} onClick={() => setViewing(o._id)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && setViewing(o._id)}>
            <div className="oitem">
              <img src={picture(o.lines[0]?.name)} alt="" />
              <div>
                <b>{o.lines.map((l) => `${l.qty} × ${l.name}${extras(l) ? ` (${extras(l)})` : ''}`).join(', ')}</b>
                <span>#{o.number} · {day}, {time}</span>
              </div>
            </div>
            <div className="oitem">
              <span className="av">{o.customer[0].toUpperCase()}</span>
              <div><b>{o.customer}</b><span>{o.table}</span></div>
            </div>
            <b className="ototal">{rupees(o.total)}</b>
            <span><span className={`st ${colour[o.status]}`}>● {label[o.status]}</span></span>
            <span className="oact">
              {nextStep[o.status] && <button onClick={(e) => { e.stopPropagation(); patch(`/orders/${o._id}`, { status: nextStep[o.status][0] }); }}>{nextStep[o.status][1]} →</button>}
            </span>
          </div>
        );
      })}
      {!shown.length && <p className="label empty">No orders match.</p>}

      {orders.some((o) => o._id === viewing) && <OrderDetails order={orders.find((o) => o._id === viewing)} menu={menu} patch={patch} onClose={() => setViewing(null)} />}

      <Pager page={current} pages={pages} go={setPage} start={current * PER_PAGE} count={shown.length} total={found.length} />
    </div>
  );
}
