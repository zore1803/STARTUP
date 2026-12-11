import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api.js';
import Site from './Site.jsx';
import Admin from './Admin.jsx';
import Kitchen from './Kitchen.jsx';
import './styles.css';

function App() {
  const [settings, setSettings] = useState({ cafeName: 'The Daily Brew', accent: '#5F7F5F' });
  useEffect(() => { api('/settings').then(setSettings).catch(() => {}); }, []);
  useEffect(() => {
    document.documentElement.style.setProperty('--accent', settings.accent);
    document.title = settings.cafeName;
  }, [settings]);

  if (location.pathname.startsWith('/kitchen')) return <Kitchen settings={settings} />;
  return location.pathname.startsWith('/admin')
    ? <Admin settings={settings} onSettings={setSettings} />
    : <Site settings={settings} />;
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
