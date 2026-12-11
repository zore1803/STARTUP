import { useState } from 'react';
import { rupees, photoUrl } from './api.js';
import TrendChart from './TrendChart.jsx';
import { nextStep } from './shared.jsx';
import OrderDetails from './OrderDetails.jsx';

// Small bar chart on a KPI card. The last (or highlighted) bar is drawn darker.
function MiniBars({ bars }) {
  const max = Math.max(1, ...bars.map((x) => x.value));
  return (
    <div className="minibars" role="img" aria-label={bars.map((x) => `${x.label}: ${x.text}`).join(', ')}>
      {bars.map((x, i) => <i key={i} className={x.strong ? 'strong' : ''} title={`${x.label}: ${x.text}`} style={{ height: `${Math.max(8, (x.value / max) * 100)}%` }} />)}
    </div>
  );
}

const statusName = { new: 'New', preparing: 'Preparing', ready: 'Ready', served: 'Completed' };
const statusClass = { new: 'st blue', preparing: 'st amber', ready: 'st green', served: 'st grey' };

export default function Overview({ data, patch, go, search }) {
  const [metric, setMetric] = useState('revenue');
  const [filter, setFilter] = useState('all');
  const [viewing, setViewing] = useState(null);
  const { orders, menu, staff, inventory, reservations, stats } = data;
  const week = stats?.week || [];
  const today = new Date().toDateString();
  const todays = orders.filter((o) => new Date(o.createdAt).toDateString() === today);
  const revenue = todays.reduce((s, o) => s + o.total, 0);
  const active = orders.filter((o) => o.status !== 'served');
  const yesterday = week[5] || { revenue: 0, orders: 0 };
  const change = (now, before) => (before ? Math.round(((now - before) / before) * 100) : null);
  const picture = (name) => photoUrl(menu.find((m) => m.name === name)?.image);

  const history = (key, format) => week.map((d, i) => ({ label: d.day, value: d[key], text: format(d[key]), strong: i === week.length - 1 }));
  // Active orders have no history, so their bars show the three stages right now.
  const stages = [['new', 'New'], ['preparing', 'Preparing'], ['ready', 'Ready']].map(([key, label]) => {
    const n = active.filter((o) => o.status === key).length;
    return { label, value: n, text: String(n), strong: true };
  });
  const cards = [
    ["Today's revenue", rupees(revenue), 'green', change(revenue, yesterday.revenue), history('revenue', rupees)],
    ["Today's orders", todays.length, 'blue', change(todays.length, yesterday.orders), history('orders', String)],
    ['Active orders', active.length, 'orange', null, stages],
  ];

  // Share of items sold in each menu category.
  const counts = {};
  for (const o of orders) for (const l of o.lines) {
    const item = menu.find((m) => m.name === l.name);
    if (item) counts[item.category] = { n: (counts[item.category]?.n || 0) + l.qty, image: item.image };
  }
  const sold = Object.values(counts).reduce((s, c) => s + c.n, 0);
  const categories = Object.entries(counts).sort((a, b) => b[1].n - a[1].n);

  const takeaway = todays.filter((o) => o.table === 'Takeaway').length;
  const dineIn = todays.length ? Math.round(((todays.length - takeaway) / todays.length) * 100) : 0;
  const peak = [...(stats?.hours || [])].sort((a, b) => b.orders - a.orders)[0];
  const peakLabel = peak?.orders ? `${peak.hour % 12 || 12} ${peak.hour < 12 ? 'AM' : 'PM'}` : '–';

  const q = search.trim().toLowerCase();
  const recent = orders
    .filter((o) => filter === 'all' || (filter === 'active' ? o.status !== 'served' : o.status === 'served'))
    .filter((o) => !q || `${o.number} ${o.customer} ${o.table} ${o.lines.map((l) => l.name).join(' ')}`.toLowerCase().includes(q))
    .slice(0, 7);

  const low = inventory.filter((s) => s.qty < s.min);
  const pending = reservations.filter((r) => r.status === 'pending');

  return (
    <div className="ov">
      <div className="ov-main">
        <div className="greet">
        <div>
          <h3>{new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening'} 👋</h3>
          <p>{active.length ? `${active.length} order${active.length > 1 ? 's are' : ' is'} waiting on you.` : 'All orders are served. Nice work!'}</p>
        </div>
        <div className="greet-actions">
          <button className="main" onClick={() => go('Orders')}>Live orders</button>
          <button onClick={() => go('Menu')}>Edit menu</button>
          <button onClick={() => go('QR Codes')}>Table QR codes</button>
        </div>
      </div>
      <div className="mcards">
          {cards.map(([label, value, tone, delta, bars]) => (
            <div className={`mcard ${tone}`} key={label}>
              <div>
                <span className="mlabel">{label}</span>
                <b>{value}</b>
                {delta !== null
                  ? <span className={'mpill ' + (delta > 0 ? 'up' : delta < 0 ? 'down' : '')}>{delta > 0 ? '↑ ' : delta < 0 ? '↓ ' : ''}{Math.abs(delta)}% vs yesterday</span>
                  : <button className="mpill link" onClick={() => go('Orders')}>View orders →</button>}
              </div>
              <MiniBars bars={bars} />
            </div>
          ))}
        </div>

        <div className="ov-pair">
          <div className="card">
            <div className="row">
              <div>
                <h3>Last 7 days</h3>
                <div className="big">{metric === 'revenue' ? rupees(week.reduce((s, d) => s + d.revenue, 0)) : `${week.reduce((s, d) => s + d.orders, 0)} orders`}</div>
              </div>
              <div className="seg">
                {['revenue', 'orders'].map((m) => <button key={m} className={metric === m ? 'on' : ''} onClick={() => setMetric(m)}>{m === 'revenue' ? 'Revenue' : 'Orders'}</button>)}
              </div>
            </div>
            <TrendChart week={week} metric={metric} />
          </div>
          <div className="card">
            <h3>Top categories</h3>
            {!categories.length && <p className="label">No sales yet.</p>}
            {categories.map(([name, c]) => (
              <div className="catrow" key={name}>
                <img src={photoUrl(c.image)} alt="" />
                <div><b>{name}</b><div className="meter"><i style={{ width: `${(c.n / sold) * 100}%` }} /></div></div>
                <span>{Math.round((c.n / sold) * 100)}%</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card scroll">
          <div className="row">
            <h3>Recent orders</h3>
            <div className="seg">
              {[['all', 'All'], ['active', 'Active'], ['done', 'Completed']].map(([k, t]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{t}</button>)}
            </div>
          </div>
          <table className="orders">
            <thead><tr><th>ORDER</th><th>ITEMS</th><th>CUSTOMER</th><th>TIME</th><th>TOTAL</th><th>STATUS</th><th /></tr></thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o._id} tabIndex={0} onClick={() => setViewing(o._id)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && setViewing(o._id)}>
                  <td><b>#{o.number}</b></td>
                  <td><span className="cat"><img src={picture(o.lines[0]?.name)} alt="" />{o.lines[0]?.name}{o.lines.length > 1 && ` +${o.lines.length - 1}`}</span></td>
                  <td>{o.customer}<br /><span className="label">{o.table}</span></td>
                  <td>{new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</td>
                  <td><b>{rupees(o.total)}</b></td>
                  <td><span className={statusClass[o.status]}>{statusName[o.status]}</span></td>
                  <td>{nextStep[o.status] && <button className="mini" onClick={(e) => { e.stopPropagation(); patch(`/orders/${o._id}`, { status: nextStep[o.status][0] }); }}>{nextStep[o.status][1]} →</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {orders.some((o) => o._id === viewing) && <OrderDetails order={orders.find((o) => o._id === viewing)} menu={menu} patch={patch} onClose={() => setViewing(null)} />}
          {!recent.length && <p className="label">No orders to show.</p>}
        </div>
      </div>

      <div className="ov-side">
        <div className="card tint">
          <h3>Today at a glance</h3>
          <div className="trio">
            <div><span className="label">Orders</span><b>{todays.length}</b></div>
            <div><span className="label">Avg value</span><b>{rupees(todays.length ? Math.round(revenue / todays.length) : 0)}</b></div>
            <div><span className="label">Peak time</span><b>{peakLabel}</b></div>
          </div>
          <div className="ring" style={{ background: `conic-gradient(var(--accent) 0 ${dineIn}%, color-mix(in srgb, var(--accent) 28%, #fff) 0)` }}>
            <div><b>{rupees(revenue)}</b><span className="label">total sales</span></div>
          </div>
          <div className="legend">
            <span><i style={{ background: 'var(--accent)' }} />Dine-in<b>{dineIn}%</b></span>
            <span><i style={{ background: 'color-mix(in srgb, var(--accent) 28%, #fff)' }} />Takeaway<b>{todays.length ? 100 - dineIn : 0}%</b></span>
          </div>
        </div>

        {(low.length > 0 || pending.length > 0) && (
          <div className="card">
            <h3>Needs attention</h3>
            {pending.length > 0 && <button className="alert" onClick={() => go('Reservations')}><span>📅 {pending.length} booking{pending.length > 1 ? 's' : ''} to confirm</span>→</button>}
            {low.length > 0 && <button className="alert" onClick={() => go('Inventory')}><span>⚠️ Low: {low.map((s) => s.name).join(', ')}</span>→</button>}
          </div>
        )}

        <div className="card list">
          <div className="row head-row"><h3>Staff on duty</h3><button className="mini" onClick={() => go('Staff')}>View all</button></div>
          {!staff.some((s) => s.onDuty) && <p className="label">Nobody is clocked in.</p>}
          {staff.filter((s) => s.onDuty).map((s) => (
            <div className="row" key={s._id}><span className="cat"><span className="av">{s.name[0]}</span><span>{s.name}<br /><span className="label">{s.role}</span></span></span><span className="label">{s.shift}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}
