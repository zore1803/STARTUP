import { api, extras } from './api.js';

// The built-in PDF fonts have no ₹ sign, so amounts are written as "Rs.".
const money = (n) => `Rs. ${n.toLocaleString('en-IN')}`;
const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

async function setup() {
  const [{ jsPDF }, settings] = await Promise.all([import('jspdf'), api('/settings').catch(() => null)]);
  return { jsPDF, brand: settings?.name || 'The Daily Brew' };
}

// Full-page A4 invoice.
export async function downloadInvoice(order) {
  const { jsPDF, brand } = await setup();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const text = (s, x, y, { size = 10, bold = false, grey = false, align = 'left' } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(grey ? 110 : 25);
    doc.text(String(s), x, y, { align });
  };
  const rule = (y) => doc.setDrawColor(220).line(18, y, 192, y);

  text(brand, 18, 24, { size: 20, bold: true });
  text('INVOICE', 192, 24, { size: 16, bold: true, align: 'right' });
  text(`Invoice no. ${order.number}`, 192, 31, { grey: true, align: 'right' });
  text(when(order.createdAt), 192, 37, { grey: true, align: 'right' });
  text('Billed to', 18, 48, { grey: true });
  text(order.customer, 18, 54, { size: 12, bold: true });
  text([order.phone, order.table].filter(Boolean).join('  |  '), 18, 60, { grey: true });

  rule(68);
  const row = (y, cells, style) => cells.forEach((c, i) => text(c, [18, 125, 158, 192][i], y, { ...style, align: i ? 'right' : 'left' }));
  row(75, ['Item', 'Qty', 'Price', 'Amount'], { bold: true });
  rule(79);
  let y = 87;
  for (const l of order.lines) {
    if (y > 265) { doc.addPage(); y = 25; }
    row(y, [l.name, l.qty, money(l.price), money(l.price * l.qty)]);
    if (extras(l)) {
      doc.setFont('helvetica', 'normal').setFontSize(8);
      const more = doc.splitTextToSize(extras(l).replace(/[“”]/g, '"'), 95);
      more.forEach((s) => { y += 4.5; text(s, 18, y, { size: 8, grey: true }); });
    }
    y += 9;
  }
  rule(y - 3);
  text('Total', 125, y + 6, { size: 13, bold: true, align: 'right' });
  text(money(order.total), 192, y + 6, { size: 13, bold: true, align: 'right' });
  text('Thank you for visiting!', 18, y + 24, { grey: true });
  doc.save(`invoice-${order.number}.pdf`);
}

// Narrow 80 mm receipt, the size a billing printer uses.
export async function downloadBill(order) {
  const { jsPDF, brand } = await setup();
  const probe = new jsPDF({ unit: 'mm' });
  probe.setFont('courier', 'normal').setFontSize(9);
  const items = order.lines.map((l) => ({ l, name: probe.splitTextToSize([l.name, extras(l) && `(${extras(l).replace(/[“”]/g, '"')})`].filter(Boolean).join(' '), 70) }));
  const height = 77 + items.reduce((h, i) => h + i.name.length * 4 + 6, 0);
  const doc = new jsPDF({ unit: 'mm', format: [80, Math.max(height, 90)] });
  let y = 10;
  const font = (size = 9, bold = false) => doc.setFont('courier', bold ? 'bold' : 'normal').setFontSize(size);
  const centre = (s, size, bold) => { font(size, bold); doc.text(String(s), 40, y, { align: 'center' }); y += 5; };
  const pair = (a, b, size, bold) => { font(size, bold); doc.text(String(a), 5, y); doc.text(String(b), 75, y, { align: 'right' }); y += 5; };
  const dash = () => { doc.setLineDashPattern([1, 1], 0).line(5, y - 2, 75, y - 2); y += 3; };

  centre(brand, 13, true);
  centre(when(order.createdAt), 8);
  dash();
  pair(`Bill #${order.number}`, order.table);
  pair('Customer', order.customer.slice(0, 24));
  if (order.phone) pair('Phone', order.phone);
  dash();
  for (const { l, name } of items) {
    font();
    doc.text(name, 5, y);
    y += name.length * 4;
    pair(`  ${l.qty} x ${money(l.price)}`, money(l.price * l.qty));
    y += 1;
  }
  dash();
  pair('TOTAL', money(order.total), 12, true);
  dash();
  centre('Thank you, visit again!', 9);
  doc.save(`bill-${order.number}.pdf`);
}
