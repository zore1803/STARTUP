export async function api(path, { method = 'GET', body, token = localStorage.getItem('token') } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Cannot reach the server'), { status: res.status });
  return data;
}
// Calls refresh as soon as the server says an order changed, and again when
// the tab is looked at, since browsers slow down timers in hidden tabs.
export function onOrderChange(refresh) {
  const events = new EventSource('/api/events');
  events.onmessage = () => refresh();
  const wake = () => { if (!document.hidden) refresh(); };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  return () => {
    events.close();
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('focus', wake);
  };
}

export const rupees = (n) => '₹' + n.toLocaleString('en-IN');

// Built-in photos are stored by name; uploaded ones by their address.
export const photoUrl = (image) => (image?.startsWith('/api/') ? image : `/images/${image || 'hero'}.jpg`);

// Shrinks a photo in the browser (phone photos are huge), then uploads it.
export async function uploadPhoto(itemId, file) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That file is not a photo we can read. Try a JPG or PNG.'); });
  const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff'; // transparent PNGs get a white background
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.82));
  const res = await fetch(`/api/menu/${itemId}/photo`, {
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg', Authorization: `Bearer ${localStorage.getItem('token')}` },
    body: blob,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const missing = res.status === 404 && !data.error; // the server is an older version
    const message = missing ? 'Your item was saved, but the server needs a restart before photos work. Then use Edit to add the photo.' : data.error || 'The photo could not be uploaded';
    throw Object.assign(new Error(message), { status: res.status });
  }
}

// Add-ons and the customer's note on one order line, as a short text.
export const extras = (l) => [...(l.addons || []), l.note && `“${l.note}”`].filter(Boolean).join(', ');
