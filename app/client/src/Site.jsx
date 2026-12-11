import { useEffect, useState } from 'react';
import { api, rupees, photoUrl } from './api.js';
import { Cart, CheckIn, ItemSheet, Labels, findProduct, unitPrice, saved } from './Ordering.jsx';
import FilterSort, { useFilterSort } from './FilterSort.jsx';

// Set when the customer arrives by scanning a table's QR code.
const params = new URLSearchParams(location.search);
const tableNumber = params.get('table') || '';
const tableKey = params.get('key') || '';
const scannedTable = /^\d{1,3}$/.test(tableNumber) && tableKey ? `Table ${tableNumber}` : '';


const filters = [
  { key: 'price', label: 'Price', options: [['any', 'Any'], ['low', 'Under ₹200', (i) => i.price < 200], ['mid', '₹200–299', (i) => i.price >= 200 && i.price < 300], ['high', '₹300+', (i) => i.price >= 300]] },
  { key: 'stock', label: 'Availability', options: [['any', 'All'], ['yes', 'Available now', (i) => i.available]] },
];
const sorts = [['menu', 'Recommended'], ['low', 'Price: low to high', (a, b) => a.price - b.price], ['high', 'Price: high to low', (a, b) => b.price - a.price], ['name', 'Name: A to Z', (a, b) => a.name.localeCompare(b.name)]];

export default function Site({ settings }) {
  const [menu, setMenu] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const { apply, controls } = useFilterSort(filters, sorts);
  const [cart, setCart] = useState([]);
  const [picking, setPicking] = useState(null);
  const [tracking, setTrack] = useState(() => localStorage.getItem('track') || '');
  const setTracking = (token) => { localStorage.setItem('track', token); setTrack(token); };
  const [open, setOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  // The buttons follow whatever categories the owner's menu has.
  const categories = ['All', ...new Set(menu.map((i) => i.category))];
  const q = query.trim().toLowerCase();
  const shown = apply(menu.filter((i) => (category === 'All' || i.category === category) && `${i.name} ${i.description}`.toLowerCase().includes(q)));

  // A table link that was typed or edited by hand is refused.
  const [badLink, setBadLink] = useState(!!tableNumber && !scannedTable);
  useEffect(() => {
    if (!scannedTable) return;
    api(`/table-check?table=${tableNumber}&key=${encodeURIComponent(tableKey)}`).then((r) => setBadLink(!r.ok)).catch(() => {});
  }, []);

  // Asked once per scan; details typed before are filled in already.
  const [guest, setGuest] = useState(() => (sessionStorage.getItem('checkedIn') && saved().customer ? saved() : null));

  const loadMenu = () => api('/menu').then(setMenu).catch((e) => setLoadError(e.message));
  useEffect(() => { loadMenu(); }, []);

  // The same item with different add-ons or notes is a separate line.
  const add = (item, { qty, options, note }) => setCart((c) => {
    const key = [item._id, ...[...options].sort(), note].join('|');
    return c.some((l) => l.key === key)
      ? c.map((l) => (l.key === key ? { ...l, qty: Math.min(20, l.qty + qty) } : l))
      : [...c, { key, id: item._id, qty, options, note }];
  });
  const change = (key, by) => setCart((c) => c.map((l) => (l.key === key ? { ...l, qty: Math.min(20, l.qty + by) } : l)).filter((l) => l.qty > 0));
  const count = cart.reduce((sum, l) => sum + l.qty, 0);
  const inCart = (id) => cart.filter((l) => l.id === id).reduce((sum, l) => sum + l.qty, 0);
  const total = cart.reduce((sum, l) => {
    const item = findProduct(menu, l.id);
    return sum + (item ? unitPrice(item, l.options) * l.qty : 0);
  }, 0);

  // A table link never shows the full website.
  if (tableNumber && badLink) {
    return (
      <div className="gate">
        <div className="gatecard" role="alert"><div><h1>Please scan again</h1><p>This table link isn't valid. Scan the QR code on your table.</p></div></div>
      </div>
    );
  }
  if (scannedTable && !guest) return <CheckIn cafeName={settings.cafeName} table={scannedTable} done={setGuest} />;

  return (
    <div id="site" className={scannedTable ? 'at-table' : 'home'}>
      {scannedTable ? (
        <header className="tablebar">
          <span className="logo">{settings.cafeName}<span>.</span></span>
          <b>{scannedTable}</b>
        </header>
      ) : (<>
      <header className="top">
        <nav className="nav-pill" aria-label="Main">
          <a className="brand" href="#home"><span className="mark">{settings.cafeName.replace(/^The /, '')[0]}</span><span className="logo">{settings.cafeName}<span>.</span></span></a>
          <div className={'links' + (navOpen ? ' open' : '')} onClick={() => setNavOpen(false)}>
            <a href="#home">Home</a><a href="#about">About</a><a href="#menu">Menu</a><a href="#book">Reservations</a><a href="#contact">Contact</a>
          </div>
          <div className="actions">
            <button className="cart" aria-label={`Cart, ${count} items`} onClick={() => setOpen(true)}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2" /></svg><b>{count}</b></button>
            <a className="btn cta" href="#book">Book a table</a>
            <button className="burger" aria-label="Open menu" aria-expanded={navOpen} onClick={() => setNavOpen(!navOpen)}>☰</button>
          </div>
        </nav>
      </header>

      <div className="wrap" id="home">
        <div className="hero">
          <div>
            <span className="badge">Open daily · 8 am – 10 pm</span>
            <h1>A little ritual.<br /><em>A better day.</em></h1>
            <p>Specialty coffee and artisan bakes, made fresh every morning. Order ahead or save yourself a table.</p>
            <a className="btn" href="#menu">View menu →</a>{' '}
            <a className="btn alt" href="#book">Reserve a table</a>
          </div>
          <div className="heroart">
            <div className="art"><img src="/images/hero.jpg" alt="Three friends raising their coffees" /></div>
            <div className="float one"><img src="/images/croissant.jpg" alt="" /><span><b>Baked this morning</b>Butter croissants</span></div>
            <div className="float two"><span className="dot" /><span><b>Order from your table</b>Scan the QR, we bring it over</span></div>
          </div>
        </div>
      </div>

      <div className="wrap perks">
        {[['☕', 'Small-batch coffee', 'Roasted in-house'], ['🥐', 'Fresh every morning', 'Hand-folded bakes'], ['📱', 'Scan and order', 'No queue at the counter'], ['🪑', 'Book your table', 'In under a minute']].map(([icon, title, text]) => (
          <div key={title}><i aria-hidden="true">{icon}</i><span><b>{title}</b>{text}</span></div>
        ))}
      </div>

      <div className="wrap split" id="about">
        <div className="collage">
          <img src="/images/flatwhite.jpg" alt="Flat whites on a wooden table" />
          <img src="/images/croissant.jpg" alt="Croissants dusted with sugar" />
        </div>
        <div>
          <div className="eyebrow">Our story</div>
          <h2>Slow mornings, made properly.</h2>
          <p>We roast in small batches, fold our croissant dough by hand and keep a corner table warm for whoever needs it.</p>
          <a className="btn" href="#book">Come visit us</a>
        </div>
      </div>

      </>)}

      {scannedTable && (
        <div className="welcome">
          <img src="/images/hero.jpg" alt="" />
          <div><span>Welcome 👋</span><h1>What would you like today?</h1><p>Order here, we'll bring it to your table.</p></div>
        </div>
      )}

      <div className="band" id="menu">
        <div className="wrap">
          {!scannedTable && <div className="sechead"><div className="eyebrow">Made fresh</div><h2>Today's menu</h2><p>Pick your favourites and add them your way.</p></div>}
          <div className="menutools">
            <input type="search" placeholder="Search the menu…" aria-label="Search the menu" value={query} onChange={(e) => setQuery(e.target.value)} />
            <FilterSort {...controls} />
          </div>
          <div className="pills">
            {categories.map((c) => {
              const photo = menu.find((i) => c === 'All' || i.category === c)?.image;
              return (
                <button key={c} className={c === category ? 'on' : ''} aria-pressed={c === category} onClick={() => setCategory(c)}>
                  {scannedTable && <img src={c === 'All' ? '/images/hero.jpg' : photoUrl(photo)} alt="" />}{c}
                </button>
              );
            })}
          </div>
          {loadError && <p className="error">{loadError}</p>}
          {menu.length > 0 && !shown.length && <p>Nothing matches. Try another search or clear the filters.</p>}
          <div className="grid">
            {shown.map((i) => (
              <div className="item" key={i._id}>
                <img className="pic" src={photoUrl(i.image)} alt={i.name} />
                <h3>{i.name}</h3><small>{i.description}</small>
                <Labels item={i} />
                <div className="row">
                  <b>{rupees(i.price)}</b>
                  <button className="add" disabled={!i.available} onClick={() => setPicking(i)}>{!i.available ? 'Sold out' : inCart(i._id) ? `Add · ${inCart(i._id)}` : 'Add'}</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {!scannedTable && (<>
      <div className="wrap gallery">
        <div className="sechead"><div className="eyebrow">From our counter</div><h2>A peek inside</h2></div>
        <div className="shots">
          {[['cappuccino', 'Cappuccino with latte art'], ['croissant', 'Fresh croissants'], ['coldbrew', 'Citrus cold brew'], ['toast', 'Avocado toast with egg'], ['muffin', 'Blueberry muffins']].map(([name, alt]) => <img key={name} src={`/images/${name}.jpg`} alt={alt} loading="lazy" />)}
        </div>
      </div>

      <Booking />

      <footer className="sitefoot" id="contact">
        <div className="wrap foot">
          <div><div className="logo">{settings.cafeName}<span>.</span></div><p>A little ritual. A better day.</p></div>
          <div><b>Explore</b><p><a href="#about">Our story</a><br /><a href="#menu">Menu</a><br /><a href="#book">Reservations</a></p></div>
          <div><b>Hours</b><p>Every day<br />8 am – 10 pm</p></div>
          <div><b>Visit</b><p>12 Garden Lane<br />Your City</p></div>
        </div>
        <div className="wrap copy">© {new Date().getFullYear()} {settings.cafeName}</div>
      </footer>
      </>)}

      {scannedTable && count > 0 && !open && (
        <button className="orderbar" onClick={() => setOpen(true)}><span>{count} item{count > 1 ? 's' : ''} · {rupees(total)}</span><b>View order →</b></button>
      )}

      {tracking && !count && !open && <button className="trackbtn" onClick={() => setOpen(true)}>Track your order →</button>}
      {picking && <ItemSheet item={picking} add={add} close={() => setPicking(null)} />}
      {open && <Cart menu={menu} cart={cart} add={add} change={change} clear={() => setCart([])} refresh={loadMenu} close={() => setOpen(false)} table={scannedTable} tableKey={tableKey} guest={scannedTable ? guest : null} editGuest={() => { setOpen(false); setGuest(null); }} tracking={tracking} setTracking={setTracking} />}
    </div>
  );
}

function Booking() {
  const [message, setMessage] = useState('');
  async function submit(e) {
    e.preventDefault();
    const form = e.target;
    const data = Object.fromEntries(new FormData(form));
    try {
      await api('/reservations', { method: 'POST', body: { ...data, guests: Number(data.guests) } });
      setMessage("✓ Request sent. We'll call you to confirm.");
      form.reset();
    } catch (err) { setMessage(err.message); }
  }
  return (
    <div className="reserve" id="book">
      <div className="wrap">
        <div className="bookcard">
          <img src="/images/flatwhite.jpg" alt="" />
          <div>
            <div className="eyebrow">Reservations</div>
            <h2>Save your favourite corner</h2>
            <p>Book a table in under a minute.</p>
            <form className="book" onSubmit={submit}>
              <label>Name<input name="name" placeholder="Your name" required /></label>
              <label>Phone<input name="phone" type="tel" placeholder="Phone number" pattern="[0-9+\- ]{7,16}" required /></label>
              <label>Date<input name="date" type="date" required /></label>
              <label>Time<input name="time" type="time" min="08:00" max="22:00" required /></label>
              <label>Guests<input name="guests" type="number" min="1" max="20" defaultValue="2" required /></label>
              <button className="btn">Book table</button>
            </form>
            <div id="booked" role="status">{message}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
