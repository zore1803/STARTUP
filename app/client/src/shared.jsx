// Sidebar pages and their icons.
export const icons = {
  Overview: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  Orders: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
  Menu: 'M4 6h16M4 12h16M4 18h10',
  Customise: 'M12 8v8M8 12h8M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  Inventory: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  Reservations: 'M5 6h14v14H5zM5 10h14M9 3v5M15 3v5',
  Customers: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4-5 8-5s7 1 8 5',
  Offers: 'M4 12V4h8l8 8-8 8zM8 8h.01',
  Staff: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c1-3 3-4 6-4s5 1 6 4M16 6a3 3 0 0 1 0 5M18 15c2 .5 3 2 3 4',
  'QR Codes': 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3h-3zM20 20h.01',
  Settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
};
export const Icon = ({ d }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
export const nextStep = { new: ['preparing', 'Start'], preparing: ['ready', 'Mark ready'], ready: ['served', 'Served'] };
