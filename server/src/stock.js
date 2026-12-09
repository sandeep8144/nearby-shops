import { q, tx } from './db.js';
import { HttpError } from './errors.js';
import { bumpOrders, bumpProducts } from './pulse.js';

/**
 * Stock is kept in each product's base unit: grams for kg/g, millilitres for l/ml, otherwise
 * pieces / dozens / packs. Order items carry base_qty in the same unit, so they subtract directly.
 */
export const baseFactor = (unit) => (unit === 'kg' || unit === 'l' ? 1000 : 1);
export const nameOf = (p) => p.names?.en ?? p.names?.[p.primary_lang] ?? Object.values(p.names ?? {})[0] ?? '';

const r2 = (n) => Math.round(n * 100) / 100;

/**
 * Takes the ordered items out of stock inside the order's transaction and notes what each cost
 * the shop (for profit). Products that aren't stock-counted are left alone.
 * Throws 409 out_of_stock (with the product) when there isn't enough left.
 */
export async function takeStock(c, shopId, orderId, items) {
  for (const it of items) {
    const { rows } = await c.query(
      `update products set stock_qty = stock_qty - $2, updated_at = now()
        where id = $1 and stock_qty is not null and stock_qty >= $2
        returning avg_cost`,
      [it.product_id, it.base_qty],
    );
    if (rows[0]) {
      it.unit_cost = rows[0].avg_cost;
      await c.query(
        `insert into stock_moves (shop_id, product_id, product_name, kind, qty, unit_cost, order_id)
         values ($1, $2, $3, 'sale', $4, $5, $6)`,
        [shopId, it.product_id, nameOf(it), -it.base_qty, rows[0].avg_cost, orderId],
      );
      continue;
    }
    const p = (await c.query('select stock_qty, avg_cost from products where id = $1', [it.product_id])).rows[0];
    if (p && p.stock_qty !== null) {
      const e = new HttpError(409, 'out_of_stock');
      e.extra = { product_id: it.product_id, left: Math.max(0, Number(p.stock_qty)) };
      throw e;
    }
    // Not counted: still remember the average cost (if the owner ever entered one) for profit.
    it.unit_cost = p?.avg_cost ?? null;
  }
  return items;
}

/** Puts the stock of a rejected / cancelled order back (once). */
export async function returnStock(c, orderId) {
  const done = await c.query(`select 1 from stock_moves where order_id = $1 and kind = 'return' limit 1`, [orderId]);
  if (done.rows[0]) return;
  const { rows } = await c.query(`select * from stock_moves where order_id = $1 and kind = 'sale'`, [orderId]);
  for (const m of rows) {
    if (!m.product_id) continue;
    await c.query(`update products set stock_qty = stock_qty + $2, updated_at = now() where id = $1 and stock_qty is not null`, [
      m.product_id,
      -Number(m.qty),
    ]);
    await c.query(
      `insert into stock_moves (shop_id, product_id, product_name, kind, qty, unit_cost, order_id)
       values ($1, $2, $3, 'return', $4, $5, $6)`,
      [m.shop_id, m.product_id, m.product_name, -Number(m.qty), m.unit_cost, orderId],
    );
  }
}

/** Weighted average buying cost after adding `qty` units that cost `amount` in total. */
function newAverage(stock, avg, qty, amount) {
  const have = Math.max(0, Number(stock ?? 0));
  const unitCost = amount / qty;
  if (avg === null || avg === undefined || have === 0) return unitCost;
  return (have * Number(avg) + amount) / (have + qty);
}

async function ownProduct(c, shopId, productId) {
  const p = (await c.query('select * from products where id = $1 and shop_id = $2 for update', [productId, shopId])).rows[0];
  if (!p) throw new HttpError(404, 'not_found');
  return p;
}

/** Owner bought stock: e.g. 2 trays × 30 eggs for ₹360. Starts counting stock if it wasn't. */
export async function recordPurchase(shopId, b) {
  const out = await tx(async (c) => {
    const p = await ownProduct(c, shopId, b.product_id);
    const qty = b.packs * b.pack_size;
    const avg = newAverage(p.stock_qty, p.avg_cost, qty, b.total_cost);
    const { rows } = await c.query(
      `update products set stock_qty = coalesce(greatest(stock_qty, 0), 0) + $2, avg_cost = $3, in_stock = true, updated_at = now()
        where id = $1 returning *`,
      [p.id, qty, avg],
    );
    await c.query(
      `insert into stock_moves (shop_id, product_id, product_name, kind, qty, unit_cost, amount, packs, pack_name, pack_size, supplier, note, created_at)
       values ($1, $2, $3, 'purchase', $4, $5, $6, $7, $8, $9, $10, $11, coalesce(($12::date + (now() at time zone 'Asia/Kolkata')::time) at time zone 'Asia/Kolkata', now()))`,
      [shopId, p.id, nameOf(p), qty, b.total_cost / qty, b.total_cost, b.packs, b.pack_name ?? null, b.pack_size,
       b.supplier ?? null, b.note ?? null, b.date ?? null],
    );
    // Some arrived broken (e.g. 2 of 30 eggs): off the shelf again, and a loss in the reports.
    const damaged = Math.min(b.damaged ?? 0, qty);
    if (damaged > 0) {
      const r2 = await c.query(`update products set stock_qty = stock_qty - $2 where id = $1 returning *`, [p.id, damaged]);
      await c.query(
        `insert into stock_moves (shop_id, product_id, product_name, kind, qty, unit_cost, note)
         values ($1, $2, $3, 'waste', $4, $5, 'broken on arrival')`,
        [shopId, p.id, nameOf(p), -damaged, avg],
      );
      return r2.rows[0];
    }
    return rows[0];
  });
  bumpProducts(shopId);
  return out;
}

/**
 * Other stock changes: sold at the counter (with the money received), thrown away, or a
 * recount that sets the exact number on the shelf.
 */
export async function adjustStock(shopId, b) {
  const out = await tx(async (c) => {
    const p = await ownProduct(c, shopId, b.product_id);
    const counted = p.stock_qty !== null;
    const have = Number(p.stock_qty ?? 0);
    let qty;
    if (b.kind === 'correction') qty = b.qty - have;
    else {
      if (counted && b.qty > have) throw new HttpError(409, 'not_enough_stock');
      qty = -b.qty;
    }
    // A recount starts counting; a counter sale / waste of an uncounted product is only noted.
    const { rows } = await c.query(
      `update products set stock_qty = case when $3 then $2::numeric else stock_qty + $2::numeric end, updated_at = now()
        where id = $1 returning *`,
      [p.id, b.kind === 'correction' ? b.qty : counted ? qty : 0, b.kind === 'correction'],
    );
    await c.query(
      `insert into stock_moves (shop_id, product_id, product_name, kind, qty, unit_cost, amount, note)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [shopId, p.id, nameOf(p), b.kind, qty, p.avg_cost, b.kind === 'counter_sale' ? b.amount ?? null : null, b.note ?? null],
    );
    return rows[0];
  });
  bumpProducts(shopId);
  return out;
}

export async function stopCounting(shopId, productId) {
  const { rows } = await q(
    `update products set stock_qty = null, updated_at = now() where id = $1 and shop_id = $2 returning *`,
    [productId, shopId],
  );
  if (!rows[0]) throw new HttpError(404, 'not_found');
  bumpProducts(shopId);
  return rows[0];
}

export async function setLowStock(shopId, productId, lowAt) {
  const { rows } = await q(`update products set low_stock_at = $3 where id = $1 and shop_id = $2 returning *`, [productId, shopId, lowAt]);
  if (!rows[0]) throw new HttpError(404, 'not_found');
  return rows[0];
}

// ------------------------------------------------------------------ reports

/** 'YYYY-MM-DD' (India time) → day bounds; defaults to today. */
export function dayRange(from, to) {
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  return { from: from ?? today, to: to ?? from ?? today };
}

const IST = `at time zone 'Asia/Kolkata'`;

/**
 * Sales, cost and profit between two dates (inclusive, India time).
 * Order sales count when the order is completed (picked up / delivered).
 */
export async function profitReport(shopId, from, to) {
  const args = [shopId, from, to];
  const inRange = (col) => `(${col} ${IST})::date between $2::date and $3::date`;

  const orders = (
    await q(
      `select o.id, o.code, o.customer_name, o.items, o.items_total, o.delivery_fee, o.express_fee, o.cash_fee, o.total, o.payment_method, o.payment_status,
              o.fulfilment, o.completed_at
         from orders o where o.shop_id = $1 and o.status = 'completed' and ${inRange('o.completed_at')}
        order by o.completed_at`,
      args,
    )
  ).rows;
  const moves = (
    await q(`select * from stock_moves where shop_id = $1 and kind <> 'sale' and kind <> 'return' and ${inRange('created_at')} order by created_at`, args)
  ).rows;

  const byProduct = new Map();
  const prod = (id, name) => {
    const k = id ?? name;
    if (!byProduct.has(k)) byProduct.set(k, { product_id: id, name, sold_qty: 0, sales: 0, cost: 0, known_cost: true, bought_qty: 0, bought: 0, waste: 0 });
    return byProduct.get(k);
  };
  const days = new Map();
  const day = (d) => {
    if (!days.has(d)) days.set(d, { date: d, orders: 0, sales: 0, cost: 0, profit: 0, purchases: 0 });
    return days.get(d);
  };
  const dateOf = (ts) => new Date(new Date(ts).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

  let sales = 0, cost = 0, fees = 0, unknownCostSales = 0, online = 0, cash = 0;
  for (const o of orders) {
    const d = day(dateOf(o.completed_at));
    d.orders++;
    fees += Number(o.delivery_fee ?? 0) + Number(o.express_fee ?? 0) + Number(o.cash_fee ?? 0);
    if (o.payment_method === 'cash') cash += Number(o.total);
    else online += Number(o.total);
    for (const it of o.items) {
      const p = prod(it.product_id, nameOf(it));
      const line = Number(it.line_total);
      p.sold_qty += Number(it.base_qty);
      p.sales += line;
      d.sales += line;
      sales += line;
      if (it.unit_cost === null || it.unit_cost === undefined) {
        p.known_cost = false;
        unknownCostSales += line;
      } else {
        const c = Number(it.unit_cost) * Number(it.base_qty);
        p.cost += c;
        d.cost += c;
        cost += c;
      }
    }
  }
  let counter = 0, purchases = 0, waste = 0;
  for (const m of moves) {
    const p = prod(m.product_id, m.product_name);
    const d = day(dateOf(m.created_at));
    const q2 = -Number(m.qty);
    if (m.kind === 'purchase') {
      p.bought_qty += Number(m.qty);
      p.bought += Number(m.amount ?? 0);
      d.purchases += Number(m.amount ?? 0);
      purchases += Number(m.amount ?? 0);
    } else if (m.kind === 'counter_sale') {
      const amt = Number(m.amount ?? 0);
      const c = m.unit_cost === null ? null : Number(m.unit_cost) * q2;
      p.sold_qty += q2;
      p.sales += amt;
      d.sales += amt;
      counter += amt;
      sales += amt;
      if (c === null) {
        p.known_cost = false;
        unknownCostSales += amt;
      } else {
        p.cost += c;
        d.cost += c;
        cost += c;
      }
    } else if (m.kind === 'waste' && m.unit_cost !== null) {
      const c = Number(m.unit_cost) * q2;
      p.waste += c;
      d.cost += c;
      waste += c;
    }
  }
  for (const d of days.values()) {
    d.profit = r2(d.sales - d.cost);
    d.sales = r2(d.sales);
    d.cost = r2(d.cost);
    d.purchases = r2(d.purchases);
  }
  const products = [...byProduct.values()]
    .map((p) => ({ ...p, sales: r2(p.sales), cost: r2(p.cost), bought: r2(p.bought), waste: r2(p.waste), profit: r2(p.sales - p.cost - p.waste) }))
    .sort((a, b) => b.sales - a.sales);

  return {
    from,
    to,
    orders: orders.length,
    sales: r2(sales),
    order_sales: r2(sales - counter),
    counter_sales: r2(counter),
    delivery_fees: r2(fees),
    cost: r2(cost),
    waste: r2(waste),
    profit: r2(sales - cost - waste),
    unknown_cost_sales: r2(unknownCostSales),
    purchases: r2(purchases),
    cash: r2(cash),
    online: r2(online),
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    products,
    order_list: orders.map((o) => ({
      id: o.id, code: o.code, customer_name: o.customer_name, total: Number(o.total), items_total: Number(o.items_total ?? o.total),
      delivery_fee: Number(o.delivery_fee ?? 0), express_fee: Number(o.express_fee ?? 0), cash_fee: Number(o.cash_fee ?? 0), payment_method: o.payment_method, fulfilment: o.fulfilment, completed_at: o.completed_at,
      items: o.items.map((it) => ({ name: nameOf(it), base_qty: Number(it.base_qty), unit: it.unit, line_total: Number(it.line_total) })),
    })),
  };
}

// ------------------------------------------------------------------ unpaid online orders

/**
 * Online orders keep their items aside while the customer pays. If nobody pays within
 * 30 minutes the order is cancelled and its stock goes back on the shelf.
 */
export async function releaseUnpaid() {
  const { rows } = await q(
    `select id from orders where status = 'pending' and payment_method <> 'cash' and payment_status = 'unpaid'
        and created_at < now() - interval '30 minutes' limit 100`,
  );
  for (const { id } of rows) {
    const o = await tx(async (c) => {
      const r = await c.query(
        `update orders set status = 'cancelled', closed_at = now()
          where id = $1 and status = 'pending' and payment_status = 'unpaid' returning shop_id, customer_id`,
        [id],
      );
      if (r.rows[0]) await returnStock(c, id);
      return r.rows[0];
    });
    if (o) bumpOrders(o.shop_id, o.customer_id);
  }
}
