import { useCallback, useEffect, useState } from 'react';
import { api, rupees, onOrderChange } from './api.js';
import CustomisePage from './CustomisePage.jsx';
import NewOrderAlert from './NewOrderAlert.jsx';
import { QrCodes } from './AdminPages.jsx';
import { Inventory, Offers, StaffPage, Customers, MenuPage } from './ManagePages.jsx';
import Overview from './Overview.jsx';
import OrdersList from './OrdersList.jsx';
import LiveBoard from './LiveBoard.jsx';
import SettingsPage from './SettingsPage.jsx';
import ReservationList from './ReservationList.jsx';
import { Icon, icons, nextStep } from './shared.jsx';

const groups = [
  ['Daily', ['Overview', 'Orders', 'Reservations']],
  ['Café', ['Menu', 'Customise', 'Inventory', 'Staff']],
  ['Grow', ['Customers', 'Offers', 'QR Codes']],
  ['Account', ['Settings']],
];

export default function Admin({ settings, onSettings }) {
  const [loggedIn, setLoggedIn] = useState(() => !!localStorage.getItem('token'));
  const [page, setPage] = useState('Overview');
  const [data, setData] = useState({ orders: [], reservations: [], menu: [], inventory: [], offers: [], staff: [], customers: [], stats: null });
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar') === 'closed');
  const toggleSidebar = () => { localStorage.setItem('sidebar', collapsed ? 'open' : 'closed'); setCollapsed(!collapsed); };

  const logout = () => { localStorage.removeItem('token'); setLoggedIn(false); };
  const fail = (e) => (e.status === 401 ? logout() : setError(e.message));
  const load = useCallback(async () => {
    try {
      const keys = ['orders', 'reservations', 'menu', 'inventory', 'offers', 'staff', 'customers', 'stats'];
      const results = await Promise.all(keys.map((k) => api('/' + k)));
      setData(Object.fromEntries(keys.map((k, i) => [k, results[i]])));
      setError('');
    } catch (e) { fail(e); }
  }, []);

  // Check for new orders every 5 seconds.
  useEffect(() => {
    if (!loggedIn) return;
    load();
    const stop = onOrderChange(load);
    const timer = setInterval(load, 5000); // backup if the live connection drops
    return () => { stop(); clearInterval(timer); };
  }, [loggedIn, load]);

  const patch = async (url, body) => {
    try { await api(url, { method: 'PATCH', body }); await load(); } catch (e) { fail(e); }
  };

  if (!loggedIn) return <Login settings={settings} done={() => setLoggedIn(true)} />;
  const active = data.orders.filter((o) => o.status !== 'served');
  const pendingCount = data.reservations.filter((r) => r.status === 'pending').length;

  return (
    <section className={'dash' + (collapsed ? ' collapsed' : '')}>
      <aside className="side">
        <div className="side-brand">
          <span className="mark">{settings.cafeName.replace(/^The /, '')[0]}</span>
          <div><b>{settings.cafeName}</b><span>Owner dashboard</span></div>
          <button className="collapse" aria-label={collapsed ? 'Open sidebar' : 'Close sidebar'} aria-expanded={!collapsed} title={collapsed ? 'Open sidebar' : 'Close sidebar'} onClick={toggleSidebar}><Icon d="M4 5h16v14H4zM9 5v14" /></button>
        </div>
        <nav aria-label="Dashboard">
          {groups.map(([title, names]) => (
            <div className="side-group" key={title}>
              <h5>{title}</h5>
              {names.map((p) => (
                <button key={p} title={collapsed ? p : undefined} aria-label={p} className={'nav' + (p === page ? ' on' : '')} aria-current={p === page ? 'page' : undefined} onClick={() => { setPage(p); scrollTo(0, 0); }}>
                  <Icon d={icons[p]} />{p}
                  {p === 'Orders' && active.length > 0 && <em>{active.length}</em>}
                  {p === 'Reservations' && pendingCount > 0 && <em>{pendingCount}</em>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <button className="nav logout" aria-label="Log out" title={collapsed ? 'Log out' : undefined} onClick={logout}><Icon d="M10 5H5v14h5M15 8l4 4-4 4M19 12H9" />Log out</button>
      </aside>
      <main>
        <div className="topbar">
          <div><h2>{page}</h2><span className="label">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
          <div className="tools">
            {page === 'Overview' && <input type="search" placeholder="Search orders…" aria-label="Search orders" value={search} onChange={(e) => setSearch(e.target.value)} />}
            <NewOrderAlert orders={data.orders} loaded={data.stats !== null} onView={() => { setPage('Orders'); scrollTo(0, 0); }} />
            <button className="bell" aria-label={`${pendingCount} bookings waiting`} onClick={() => setPage('Reservations')}><Icon d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />{pendingCount > 0 && <b>{pendingCount}</b>}</button>
            <a className="btn alt" href="/kitchen" target="_blank">Kitchen ↗</a>
            <a className="btn alt" href="/" target="_blank">View website ↗</a>
            <div className="who"><span className="av">{settings.cafeName.replace(/^The /, '')[0]}</span><div><b>Owner</b><br /><span className="label">Admin</span></div></div>
          </div>
        </div>
        {error && <p className="error">{error}</p>}
        {page === 'Overview' && <Overview data={data} patch={patch} go={setPage} search={search} />}
        {page === 'Customise' && <CustomisePage menu={data.menu} reload={load} fail={fail} />}
        {page === 'Inventory' && <Inventory list={data.inventory} reload={load} fail={fail} />}
        {page === 'Customers' && <Customers list={data.customers} />}
        {page === 'Offers' && <Offers list={data.offers} reload={load} fail={fail} />}
        {page === 'Staff' && <StaffPage list={data.staff} reload={load} fail={fail} />}
        {page === 'QR Codes' && <QrCodes cafeName={settings.cafeName} />}
        {page === 'Orders' && <>
          <LiveBoard orders={data.orders} menu={data.menu} patch={patch} />
          <OrdersList orders={data.orders} menu={data.menu} patch={patch} />
        </>}
        {page === 'Menu' && <MenuPage list={data.menu} reload={load} fail={fail} />}
        {page === 'Reservations' && <ReservationList list={data.reservations} patch={patch} />}
        {page === 'Settings' && <SettingsPage settings={settings} onSettings={onSettings} reload={load} fail={fail} />}
      </main>
    </section>
  );
}

function Login({ settings, done }) {
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    try {
      const { token, role } = await api('/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      if (role === 'kitchen') { localStorage.setItem('kitchenToken', token); location.assign('/kitchen'); return; }
      localStorage.setItem('token', token);
      done();
    } catch (err) { setError(err.message); }
  }
  return (
    <div className="login">
      <form className="card" onSubmit={submit}>
        <h2>{settings.cafeName}</h2>
        <p className="label">Owner login</p><br />
        <input name="email" type="email" placeholder="Email" aria-label="Email" required />
        <input name="password" type="password" placeholder="Password" aria-label="Password" required />
        {error && <p className="error">{error}</p>}
        <button className="btn wide">Log in</button>
      </form>
    </div>
  );
}
