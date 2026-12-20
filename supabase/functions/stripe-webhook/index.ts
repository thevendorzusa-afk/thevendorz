// POST /functions/v1/stripe-webhook   (deploy with --no-verify-jwt; Stripe signs the request instead)
// Marks orders paid and saves the delivery address when Stripe confirms payment.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { isLocalZip, type Settings } from '../_shared/pricing.ts';

const WEBHOOK_SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';
const enc = new TextEncoder();

async function verify(payload: string, header: string | null): Promise<boolean> {
  if (!header || !WEBHOOK_SECRET) return false;
  const t = header.split(',').find((kv) => kv.startsWith('t='))?.slice(2);
  const sigs = header.split(',').filter((kv) => kv.startsWith('v1=')).map((kv) => kv.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${payload}`)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  return sigs.some((s) => s.length === hex.length && [...s].reduce((d, ch, i) => d | (ch.charCodeAt(0) ^ hex.charCodeAt(i)), 0) === 0);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const payload = await req.text();
  if (!(await verify(payload, req.headers.get('stripe-signature')))) return new Response('Bad signature', { status: 400 });

  const event = JSON.parse(payload);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const session = event.data?.object ?? {};

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    if (session.payment_status !== 'paid') return new Response('waiting for payment');
    const ship = session.collected_information?.shipping_details ?? session.shipping_details ?? null;
    const addr = ship?.address ?? null;

    const { data: order } = await db.from('orders')
      .select('id,status,delivery_method,total_cents,phone,admin_notes')
      .eq('stripe_session_id', session.id).single();
    if (!order) return new Response('order not found', { status: 200 });
    if (order.status !== 'pending_payment' && order.status !== 'cancelled') return new Response('already handled');

    const notes: string[] = order.admin_notes ? [order.admin_notes] : [];
    if (order.delivery_method === 'local' && addr) {
      const { data: s } = await db.from('settings').select('*').eq('id', 1).single<Settings>();
      if (s && !isLocalZip(s, addr.postal_code ?? '')) notes.push(`⚠ Local delivery chosen, but address ZIP ${addr.postal_code} is outside the local area.`);
    }
    if (session.amount_total !== order.total_cents) notes.push(`⚠ Stripe charged ${session.amount_total}¢, order total was ${order.total_cents}¢.`);

    await db.from('orders').update({
      status: 'paid',
      paid_at: new Date().toISOString(),
      amount_paid_cents: session.amount_total,
      stripe_payment_intent: session.payment_intent ?? null,
      ship_name: ship?.name ?? '',
      ship_address: addr,
      phone: order.phone || session.customer_details?.phone || '',
      admin_notes: notes.join('\n'),
    }).eq('id', order.id);
  }

  if (event.type === 'checkout.session.expired') {
    await db.from('orders').update({ status: 'cancelled', admin_notes: 'Checkout expired without payment' })
      .eq('stripe_session_id', session.id).eq('status', 'pending_payment');
  }

  if (event.type === 'charge.refunded') {
    const pi = session.payment_intent;
    if (pi && session.refunded) await db.from('orders').update({ status: 'refunded' }).eq('stripe_payment_intent', pi);
  }

  return new Response('ok');
});
