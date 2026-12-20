// POST /functions/v1/create-checkout
// Body: { items: [{product_id, count, pack?, choices?, design?}], delivery_method: 'local'|'shipping',
//         customer: {name, email, phone, organization, needed_by, notes, zip} }
// Prices come from the database, never from the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { deliveryCents, isLocalZip, priceLine, type Settings } from '../_shared/pricing.ts';

const SITE_URL = (Deno.env.get('SITE_URL') ?? 'https://thevendorz.com').replace(/\/$/, '');
const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? SITE_URL,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => json({ error: message }, status);

const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Method not allowed', 405);
  if (!STRIPE_SECRET_KEY) return fail('Payments are not set up yet.', 500);

  let body: any;
  try { body = await req.json(); } catch { return fail('Invalid request'); }

  const c = body?.customer ?? {};
  const customer = {
    name: str(c.name, 120), email: str(c.email, 200), phone: str(c.phone, 40),
    organization: str(c.organization, 160), notes: str(c.notes, 1000), zip: str(c.zip, 10),
    needed_by: /^\d{4}-\d{2}-\d{2}$/.test(str(c.needed_by)) ? str(c.needed_by) : null,
  };
  const method = body?.delivery_method;
  if (!customer.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customer.email)) return fail('Please enter your name and a valid email.');
  if (!customer.phone) return fail('Please enter a phone number so we can coordinate delivery.');
  if (method !== 'local' && method !== 'shipping') return fail('Choose local delivery or shipping.');

  const rawItems = Array.isArray(body?.items) ? body.items.slice(0, 30) : [];
  if (!rawItems.length) return fail('Your cart is empty.');
  const ids = [...new Set(rawItems.map((it: any) => str(it?.product_id, 64)).filter(Boolean))];

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const { data: settings, error: sErr } = await db.from('settings').select('*').eq('id', 1).single<Settings>();
  if (sErr || !settings) return fail('Store settings missing.', 500);
  if (method === 'shipping' && !settings.shipping_enabled) return fail('Shipping is not available right now.');
  if (method === 'local' && !isLocalZip(settings, customer.zip)) {
    return fail('That ZIP code is outside our local delivery area. Choose shipping instead.');
  }

  const { data: products, error: pErr } = await db
    .from('products')
    .select('*, seasons!inner(name,status,order_deadline)')
    .in('id', ids);
  if (pErr) return fail('Could not load products.', 500);

  const today = new Date().toISOString().slice(0, 10);
  const lines = [];
  for (const it of rawItems) {
    const p: any = products?.find((x) => x.id === str(it?.product_id, 64));
    if (!p || !p.active || p.seasons.status !== 'open') return fail('Something in your order is no longer available. Please refresh.');
    if (p.seasons.order_deadline && p.seasons.order_deadline < today) return fail(`Orders for ${p.seasons.name} are closed.`);
    try {
      lines.push({ p, season: p.seasons.name as string, priced: priceLine(p, it) });
    } catch (e) {
      return fail((e as Error).message);
    }
  }

  const totalBags = lines.reduce((n, l) => n + (l.p.unit === 'bag' ? l.priced.units : 0), 0);
  const subtotal = lines.reduce((n, l) => n + l.priced.total_cents, 0);
  const delivery = deliveryCents(settings, method, totalBags, subtotal);
  const needsProof = lines.some((l) => l.p.requires_proof);

  const { data: order, error: oErr } = await db.from('orders').insert({
    customer_name: customer.name, email: customer.email, phone: customer.phone,
    organization: customer.organization, notes: customer.notes, needed_by: customer.needed_by,
    delivery_method: method, total_bags: totalBags, needs_proof: needsProof,
    subtotal_cents: subtotal, delivery_cents: delivery, total_cents: subtotal + delivery,
  }).select('id, order_number').single();
  if (oErr || !order) return fail('Could not create the order.', 500);

  const { error: iErr } = await db.from('order_items').insert(lines.map((l) => ({
    order_id: order.id, product_id: l.p.id, product_name: l.p.name, season_name: l.season, unit: l.p.unit,
    unit_price_cents: l.priced.unit_price_cents, quantity: l.priced.quantity,
    pack_qty: l.priced.pack_qty, pack_label: l.priced.pack_label, total_units: l.priced.units,
    choices: l.priced.choices, design: l.priced.design, line_total_cents: l.priced.total_cents,
  })));
  if (iErr) return fail('Could not save the order items.', 500);

  // Stripe Checkout Session (REST API, form-encoded)
  const f = new URLSearchParams();
  f.set('mode', 'payment');
  f.set('customer_email', customer.email);
  f.set('client_reference_id', order.order_number);
  f.set('metadata[order_id]', order.id);
  f.set('metadata[order_number]', order.order_number);
  f.set('payment_intent_data[metadata][order_number]', order.order_number);
  f.set('payment_intent_data[description]', `The Vendorz order ${order.order_number}`);
  f.set('success_url', `${SITE_URL}/order-success.html?order=${order.order_number}`);
  f.set('cancel_url', `${SITE_URL}/shop.html?cancelled=1`);
  f.set('phone_number_collection[enabled]', 'true');
  f.set('shipping_address_collection[allowed_countries][0]', 'US');
  lines.forEach((l, i) => {
    const bits = [l.priced.pack_label, ...Object.values(l.priced.choices)].filter(Boolean).join(' · ');
    const d = l.priced.design;
    const designNote = !d ? '' : d.mode === 'text' ? `Text: "${d.text}"` : d.mode === 'upload' ? 'Your uploaded logo' : `Design: ${d.template}`;
    // Multi-buy prices (e.g. 4 sheets for $25) don't divide evenly per piece, so send them as one line.
    const even = l.priced.unit_price_cents * l.priced.quantity === l.priced.total_cents;
    const qtyLabel = even ? '' : ` (${l.priced.quantity} ${l.p.unit}s)`;
    f.set(`line_items[${i}][quantity]`, even ? String(l.priced.quantity) : '1');
    f.set(`line_items[${i}][price_data][currency]`, 'usd');
    f.set(`line_items[${i}][price_data][unit_amount]`, String(even ? l.priced.unit_price_cents : l.priced.total_cents));
    f.set(`line_items[${i}][price_data][product_data][name]`, `${l.p.name}${qtyLabel}${bits ? ' — ' + bits : ''}`.slice(0, 250));
    const desc = [l.season, designNote].filter(Boolean).join(' · ').slice(0, 500);
    if (desc) f.set(`line_items[${i}][price_data][product_data][description]`, desc);
  });
  f.set('shipping_options[0][shipping_rate_data][type]', 'fixed_amount');
  f.set('shipping_options[0][shipping_rate_data][fixed_amount][amount]', String(delivery));
  f.set('shipping_options[0][shipping_rate_data][fixed_amount][currency]', 'usd');
  f.set('shipping_options[0][shipping_rate_data][display_name]',
    method === 'local' ? (delivery === 0 ? 'Free local delivery (Brooklyn)' : 'Local delivery (Brooklyn)') : 'Shipping');

  const sr = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: f,
  });
  const session = await sr.json();
  if (!sr.ok) {
    console.error('stripe error', session?.error?.message);
    await db.from('orders').update({ status: 'cancelled', admin_notes: 'Stripe checkout could not start' }).eq('id', order.id);
    return fail('Payment could not start. Please try again or contact us.', 502);
  }
  await db.from('orders').update({ stripe_session_id: session.id }).eq('id', order.id);

  return json({ url: session.url, order_number: order.order_number });
});
