import { useEffect } from 'react';
import { rupees, photoUrl, extras } from './api.js';
import { nextStep } from './shared.jsx';
import { downloadInvoice, downloadBill } from './invoice.js';

const label = { new: 'New', preparing: 'Preparing', ready: 'Ready', served: 'Completed' };
const colour = { new: 'blue', preparing: 'amber', ready: 'green', served: 'grey' };

export default function OrderDetails({ order, menu, patch, onClose }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const save = (make) => make(order).catch(() => alert('The file could not be created. Please try again.'));

  const at = new Date(order.createdAt);
  const next = nextStep[order.status];
  return (
    <div className="modal" onClick={onClose}>
      <div className="history" role="dialog" aria-label={`Order ${order.number}`} onClick={(e) => e.stopPropagation()}>
        <header>
          <div>
            <h3>Order #{order.number}</h3>
            <span>{at.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })} · {at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span>
          </div>
          <button className="x" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="hlist">
          <div className="dmeta">
            <div><small>Customer</small><b>{order.customer}</b>{order.phone && <small>{order.phone}</small>}</div>
            <div><small>Table</small><b>{order.table}</b></div>
            <div><small>Status</small><span className={`st ${colour[order.status]}`}>{label[order.status]}</span></div>
          </div>
          {order.lines.map((l, i) => (
            <div className="dline" key={i}>
              <img src={photoUrl(menu.find((m) => m.name === l.name)?.image)} alt="" />
              <span><b>{l.name}</b><small>{l.qty} × {rupees(l.price)}</small>{extras(l) && <small>{extras(l)}</small>}</span>
              <b>{rupees(l.price * l.qty)}</b>
            </div>
          ))}
          <div className="dtotal"><span>Total</span><span>{rupees(order.total)}</span></div>
          <div className="dfiles">
            <button onClick={() => save(downloadInvoice)}>⬇ Invoice</button>
            <button onClick={() => save(downloadBill)}>⬇ Bill</button>
          </div>
          {next && <button className="dnext" onClick={() => patch(`/orders/${order._id}`, { status: next[0] })}>{next[1]} →</button>}
        </div>
      </div>
    </div>
  );
}
