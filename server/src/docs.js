import jwt from 'jsonwebtoken';
import PDFDocument from 'pdfkit';
import { Router } from 'express';

import { q } from './db.js';
import { ah, HttpError } from './errors.js';
import { nameOf, profitReport } from './stock.js';

/**
 * Bills and sales reports as files. The app can't attach its sign-in token to a link the phone's
 * browser opens, so it first asks for a short-lived signed link (10 minutes, one document).
 */
const SECRET = process.env.JWT_SECRET;
export const docs = Router();

export function docLink(req, payload, filename) {
  const t = jwt.sign(payload, SECRET, { algorithm: 'HS256', expiresIn: '10m' });
  return `${req.protocol}://${req.get('host')}/api/docs/${t}/${encodeURIComponent(filename)}`;
}

function readLink(token) {
  try {
    return jwt.verify(token, SECRET, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(410, 'link_expired');
  }
}

// ------------------------------------------------------------------ formatting

const money = (n) => `Rs. ${Number(n ?? 0).toFixed(2)}`;
const IST_MS = 5.5 * 3600_000;
const istDate = (ts) => {
  const d = new Date(new Date(ts).getTime() + IST_MS);
  return d.toISOString().slice(0, 10).split('-').reverse().join('-');
};
const istTime = (ts) => new Date(new Date(ts).getTime() + IST_MS).toISOString().slice(11, 16);

/** 1500 g → "1.5 kg", 3 pc → "3 pc". */
export function fmtQty(base, unit) {
  const n = Number(base);
  const clean = (v) => String(Math.round(v * 1000) / 1000);
  if (unit === 'kg' || unit === 'g') return n >= 1000 ? `${clean(n / 1000)} kg` : `${clean(n)} g`;
  if (unit === 'l' || unit === 'ml') return n >= 1000 ? `${clean(n / 1000)} l` : `${clean(n)} ml`;
  return `${clean(n)} ${unit}`;
}

/** The built-in PDF font has no Indian scripts: fall back to the English / catalogue name. */
function latinName(item) {
  const n = nameOf(item);
  if (/^[\x20-\x7E]*$/.test(n)) return n;
  for (const v of Object.values(item.names ?? {})) if (/^[\x20-\x7E]+$/.test(v)) return v;
  if (item.catalog_key) return item.catalog_key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return 'Item';
}
const latin = (s) => String(s ?? '').replace(/[^\x20-\x7E]/g, '').trim();

const GREEN = '#1B7F4B';
const GREY = '#6B7280';

function header(doc, title, shop, right) {
  doc.rect(0, 0, doc.page.width, 92).fill(GREEN);
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(20).text(latin(shop.name) || 'Shop', 40, 24, { width: 330 });
  doc.font('Helvetica').fontSize(9).text([latin(shop.address), shop.mobile ? `Phone ${shop.mobile}` : ''].filter(Boolean).join('  |  '), 40, 52, {
    width: 330,
  });
  doc.font('Helvetica-Bold').fontSize(16).text(title, 360, 24, { width: 195, align: 'right' });
  doc.font('Helvetica').fontSize(9).text(right, 360, 48, { width: 195, align: 'right' });
  doc.fillColor('#111');
  doc.y = 112;
}

/** Draws a simple table; columns: [{label, width, align}] */
function table(doc, cols, rows, { bold = [] } = {}) {
  const x0 = 40;
  const drawRow = (cells, opts = {}) => {
    if (doc.y > doc.page.height - 80) doc.addPage();
    const y = doc.y;
    let x = x0;
    const h = Math.max(
      ...cells.map((c, i) => doc.font(opts.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5).heightOfString(String(c), { width: cols[i].width - 8 })),
    );
    if (opts.fill) doc.rect(x0, y - 4, 515, h + 8).fill(opts.fill).fillColor('#111');
    cells.forEach((c, i) => {
      doc.font(opts.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5).fillColor(opts.color ?? '#111')
        .text(String(c), x + 4, y, { width: cols[i].width - 8, align: cols[i].align ?? 'left' });
      x += cols[i].width;
    });
    doc.y = y + h + 8;
    if (!opts.fill) doc.moveTo(x0, doc.y - 4).lineTo(x0 + 515, doc.y - 4).strokeColor('#E5E7EB').lineWidth(0.6).stroke();
  };
  drawRow(cols.map((c) => c.label), { bold: true, fill: '#EEF6F0' });
  rows.forEach((r, i) => drawRow(r, { bold: bold.includes(i) }));
}

function totals(doc, lines) {
  doc.moveDown(0.4);
  for (const [label, value, strong] of lines) {
    const y = doc.y;
    doc.font(strong ? 'Helvetica-Bold' : 'Helvetica').fontSize(strong ? 12 : 10).fillColor(strong ? GREEN : '#111');
    doc.text(label, 300, y, { width: 150, align: 'right' });
    doc.text(value, 455, y, { width: 96, align: 'right' });
    doc.moveDown(0.25);
  }
  doc.fillColor('#111');
}

function footer(doc, text) {
  doc.font('Helvetica').fontSize(8).fillColor(GREY).text(text, 40, doc.page.height - 50, { width: 515, align: 'center' });
}

function sendPdf(res, filename, build) {
  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: filename } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  doc.pipe(res);
  build(doc);
  doc.end();
}

// ------------------------------------------------------------------ bill

async function billData(orderId) {
  const o = (
    await q(
      `select o.*, s.name as shop_name, s.address as shop_address, s.mobile as shop_mobile
         from orders o join shops s on s.id = o.shop_id where o.id = $1`,
      [orderId],
    )
  ).rows[0];
  if (!o) throw new HttpError(404, 'not_found');
  if (o.status !== 'completed') throw new HttpError(409, 'not_completed');
  return o;
}

export const billNo = (o) => `${istDate(o.completed_at).split('-').reverse().join('')}-${o.code}`;

function renderBill(res, o) {
  sendPdf(res, `bill-${billNo(o)}.pdf`, (doc) => {
    header(doc, 'BILL', { name: o.shop_name, address: o.shop_address, mobile: o.shop_mobile }, `Bill no. ${billNo(o)}\n${istDate(o.completed_at)}  ${istTime(o.completed_at)}`);
    doc.font('Helvetica-Bold').fontSize(10).text('Billed to', 40, doc.y);
    doc.font('Helvetica').fontSize(10).text(`${latin(o.customer_name) || 'Customer'}${o.customer_mobile ? `  |  ${o.customer_mobile}` : ''}`);
    if (o.fulfilment === 'delivery' && o.delivery_address) doc.fillColor(GREY).fontSize(9).text(`Delivered to: ${latin(o.delivery_address)}`).fillColor('#111');
    else doc.fillColor(GREY).fontSize(9).text('Picked up at the shop').fillColor('#111');
    doc.moveDown(0.8);

    const rows = o.items.map((it, i) => [
      i + 1,
      latinName(it) + (Number(it.saved) > 0 ? `\n(offer saved ${money(it.saved)})` : ''),
      fmtQty(it.base_qty, it.unit),
      `${money(it.price)} / ${fmtQty(Number(it.unit_qty) * (it.unit === 'kg' || it.unit === 'l' ? 1000 : 1), it.unit)}`,
      money(it.line_total),
    ]);
    table(
      doc,
      [
        { label: '#', width: 28 },
        { label: 'Item', width: 207 },
        { label: 'Qty', width: 80, align: 'right' },
        { label: 'Rate', width: 110, align: 'right' },
        { label: 'Amount', width: 90, align: 'right' },
      ],
      rows,
    );
    const saved = o.items.reduce((s, it) => s + Number(it.saved ?? 0), 0);
    const lines = [['Items total', money(o.items_total ?? o.total)]];
    if (Number(o.delivery_fee) > 0) lines.push([`Delivery${o.delivery_km ? ` (${Number(o.delivery_km)} km)` : ''}`, money(o.delivery_fee)]);
    if (Number(o.express_fee) > 0) lines.push(['Urgent service', money(o.express_fee)]);
    if (Number(o.cash_fee) > 0) lines.push(['Pay-at-shop charge', money(o.cash_fee)]);
    lines.push(['Total', money(o.total), true]);
    if (saved > 0) lines.push(['You saved', money(saved)]);
    totals(doc, lines);

    doc.moveDown(1);
    const pay = o.payment_method === 'cash' ? 'Cash' : o.payment_method === 'card' ? 'Card (test)' : 'UPI';
    const status = o.payment_status === 'paid' ? 'Paid' : o.payment_method === 'cash' ? 'Paid in cash' : 'Payment to be confirmed';
    doc.font('Helvetica').fontSize(10).text(`Payment: ${pay}  |  ${status}${o.payment_ref ? `  |  Ref ${latin(o.payment_ref)}` : ''}`, 40);
    doc.fillColor(GREY).fontSize(9).text(`Order code ${o.code}  |  Ordered ${istDate(o.created_at)} ${istTime(o.created_at)}`);
    footer(doc, 'Thank you for shopping with us!  |  Made with Nearby Shops');
  });
}

// ------------------------------------------------------------------ sales report

const range = (r) => (r.from === r.to ? istDate(`${r.from}T00:00:00+05:30`) : `${istDate(`${r.from}T00:00:00+05:30`)} to ${istDate(`${r.to}T00:00:00+05:30`)}`);

function renderReportPdf(res, shop, r) {
  sendPdf(res, `sales-${r.from}${r.to !== r.from ? `-to-${r.to}` : ''}.pdf`, (doc) => {
    header(doc, 'SALES REPORT', shop, range(r));
    const box = (x, label, value, color) => {
      doc.roundedRect(x, doc.y, 120, 52, 6).fillAndStroke('#F7FAF8', '#E5E7EB');
      doc.fillColor(GREY).font('Helvetica').fontSize(8.5).text(label, x + 10, doc.y + 9, { width: 100 });
      doc.fillColor(color ?? '#111').font('Helvetica-Bold').fontSize(13).text(value, x + 10, doc.y + 2, { width: 100 });
    };
    const y = doc.y;
    [['Sales', money(r.sales)], ['Cost of goods', money(r.cost + r.waste)], ['Profit', money(r.profit), r.profit >= 0 ? GREEN : '#C0392B'], ['Orders', String(r.orders)]].forEach(
      ([l, v, c], i) => {
        doc.y = y;
        box(40 + i * 132, l, v, c);
      },
    );
    doc.y = y + 66;
    doc.font('Helvetica').fontSize(9).fillColor(GREY).text(
      `Cash ${money(r.cash)}  |  Online ${money(r.online)}  |  Counter sales ${money(r.counter_sales)}  |  Delivery, urgent & pay-at-shop fees ${money(r.delivery_fees)}  |  Stock bought ${money(r.purchases)}`,
      40,
    );
    if (r.unknown_cost_sales > 0)
      doc.text(`Note: ${money(r.unknown_cost_sales)} of sales had no buying price entered, so their profit is not counted.`);
    doc.fillColor('#111').moveDown(1);

    if (r.days.length > 1) {
      doc.font('Helvetica-Bold').fontSize(11).text('Day by day', 40).moveDown(0.4);
      table(
        doc,
        [
          { label: 'Date', width: 115 },
          { label: 'Orders', width: 70, align: 'right' },
          { label: 'Sales', width: 110, align: 'right' },
          { label: 'Cost', width: 110, align: 'right' },
          { label: 'Profit', width: 110, align: 'right' },
        ],
        r.days.map((d) => [istDate(`${d.date}T00:00:00+05:30`), d.orders, money(d.sales), money(d.cost), money(d.profit)]),
      );
      doc.moveDown(1);
    }

    doc.font('Helvetica-Bold').fontSize(11).text('Items', 40).moveDown(0.4);
    table(
      doc,
      [
        { label: 'Item', width: 165 },
        { label: 'Sold', width: 70, align: 'right' },
        { label: 'Sales', width: 95, align: 'right' },
        { label: 'Cost', width: 95, align: 'right' },
        { label: 'Profit', width: 90, align: 'right' },
      ],
      r.products.filter((p) => p.sales > 0 || p.waste > 0).map((p) => [latin(p.name) || 'Item', p.sold_qty ? String(Math.round(p.sold_qty * 1000) / 1000) : '-', money(p.sales), p.known_cost ? money(p.cost + p.waste) : '?', p.known_cost ? money(p.profit) : '?']),
    );

    if (r.order_list.length) {
      doc.moveDown(1);
      doc.font('Helvetica-Bold').fontSize(11).text('Orders', 40).moveDown(0.4);
      table(
        doc,
        [
          { label: 'Time', width: 80 },
          { label: 'Code', width: 50 },
          { label: 'Customer', width: 120 },
          { label: 'Items', width: 175 },
          { label: 'Total', width: 90, align: 'right' },
        ],
        r.order_list.map((o) => [
          `${r.from === r.to ? '' : `${istDate(o.completed_at).slice(0, 5)} `}${istTime(o.completed_at)}`,
          o.code,
          latin(o.customer_name),
          o.items.map((it) => `${it.name} x ${fmtQty(it.base_qty, it.unit)}`).map(latin).join(', '),
          `${money(o.total)}\n${o.payment_method === 'cash' ? 'cash' : 'online'}${o.fulfilment === 'delivery' ? ', delivery' : ''}`,
        ]),
      );
    }
    footer(doc, `Made with Nearby Shops on ${istDate(Date.now())} ${istTime(Date.now())}`);
  });
}

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function renderReportCsv(res, r) {
  const lines = [['Date', 'Time', 'Order code', 'Customer', 'Item', 'Qty', 'Unit', 'Amount', 'Payment', 'Type']];
  for (const o of r.order_list) {
    const d = istDate(o.completed_at);
    const t = istTime(o.completed_at);
    for (const it of o.items) lines.push([d, t, o.code, o.customer_name, it.name, it.base_qty, it.unit, it.line_total.toFixed(2), o.payment_method, o.fulfilment]);
    if (o.delivery_fee > 0) lines.push([d, t, o.code, o.customer_name, 'Delivery fee', '', '', o.delivery_fee.toFixed(2), o.payment_method, o.fulfilment]);
    if (o.express_fee > 0) lines.push([d, t, o.code, o.customer_name, 'Urgent service', '', '', o.express_fee.toFixed(2), o.payment_method, o.fulfilment]);
    if (o.cash_fee > 0) lines.push([d, t, o.code, o.customer_name, 'Pay-at-shop charge', '', '', o.cash_fee.toFixed(2), o.payment_method, o.fulfilment]);
  }
  lines.push([]);
  lines.push(['Summary']);
  lines.push(['Sales', r.sales]);
  lines.push(['Counter sales', r.counter_sales]);
  lines.push(['Cost of goods', r.cost]);
  lines.push(['Waste', r.waste]);
  lines.push(['Profit', r.profit]);
  lines.push(['Stock bought', r.purchases]);
  lines.push([]);
  lines.push(['Item', 'Sold qty', 'Sales', 'Cost', 'Profit']);
  for (const p of r.products) lines.push([p.name, p.sold_qty, p.sales, p.known_cost ? p.cost + p.waste : '', p.known_cost ? p.profit : '']);
  const body = '﻿' + lines.map((l) => l.map(csvCell).join(',')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="sales-${r.from}${r.to !== r.from ? `-to-${r.to}` : ''}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(body);
}

// ------------------------------------------------------------------ route

docs.get(
  '/docs/:token/:name',
  ah(async (req, res) => {
    const p = readLink(req.params.token);
    if (p.doc === 'bill') return renderBill(res, await billData(p.order));
    if (p.doc === 'report') {
      const shop = (await q('select name, address, mobile from shops where id = $1', [p.shop])).rows[0];
      if (!shop) throw new HttpError(404, 'not_found');
      const r = await profitReport(p.shop, p.from, p.to);
      return p.format === 'csv' ? renderReportCsv(res, r) : renderReportPdf(res, shop, r);
    }
    throw new HttpError(404, 'not_found');
  }),
);
