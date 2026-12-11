import { useEffect, useState } from 'react';
import { api, rupees, extras } from './api.js';

const date = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const time = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const statusTone = { new: 'blue', preparing: 'orange', ready: 'green', served: 'gray' };

// One customer's order history. Click an order to see what was in it.
export default function CustomerOrders({ customer, onClose }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const key = customer.name.toLowerCase();
    const { phone } = customer;
    api(phone ? `/orders?phone=${encodeURIComponent(phone)}` : `/orders?customer=${encodeURIComponent(customer.name)}`)
      // The filter also covers a server that has not been restarted and ignores the query.
      .then((list) => setOrders(list.filter((o) => (phone ? o.phone === phone : !o.phone && o.customer.toLowerCase() === key))))
      .catch((e) => setError(e.message));
  }, [customer.name, customer.phone]);

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  return (
    <div className="modal" onClick={onClose}>
      <div className="history" role="dialog" aria-label={`Orders by ${customer.name}`} onClick={(e) => e.stopPropagation()}>
        <header>
          <div><h3>{customer.name}</h3><span>{customer.phone && `${customer.phone} · `}{customer.orders} orders · {rupees(customer.spent)} spent</span></div>
          <button className="x" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="hlist">
          {error && <p className="label empty">{error}</p>}
          {!error && !orders && <p className="label empty">Loading orders…</p>}
          {orders?.map((o) => (
            <div className={'horder' + (open === o._id ? ' open' : '')} key={o._id}>
              <button className="hhead" aria-expanded={open === o._id} onClick={() => setOpen(open === o._id ? null : o._id)}>
                <span><b>#{o.number}</b><small>{date(o.createdAt)} · {time(o.createdAt)}</small></span>
                <span className={`st ${statusTone[o.status]}`}>{o.status[0].toUpperCase() + o.status.slice(1)}</span>
                <b>{rupees(o.total)}</b>
                <i aria-hidden="true">›</i>
              </button>
              {open === o._id && (
                <div className="hlines">
                  <p>Ordered at {time(o.createdAt)} · {o.table}</p>
                  {o.lines.map((l, i) => (
                    <div key={i}><span>{l.qty} × {l.name}{extras(l) && ` (${extras(l)})`}</span><span>{rupees(l.price * l.qty)}</span></div>
                  ))}
                  <div className="htotal"><span>Total</span><span>{rupees(o.total)}</span></div>
                </div>
              )}
            </div>
          ))}
          {orders && orders.length < customer.orders && <p className="label empty">Showing {orders.length} of {customer.orders} orders. Restart the app to see all.</p>}
        </div>
      </div>
    </div>
  );
}
