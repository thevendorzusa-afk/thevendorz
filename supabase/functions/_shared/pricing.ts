// Pricing rules. The browser has a display-only copy in assets/js/store.js (priceLine / deliveryCents);
// this server copy decides what the customer is actually charged. Keep the two in sync.
export type Settings = {
  local_delivery_fee_cents: number;
  free_delivery_min_bags: number;
  free_delivery_min_cents: number;
  local_zip_prefixes: string[];
  shipping_base_cents: number;
  shipping_per_bag_cents: number;
  shipping_enabled: boolean;
};

export type Product = {
  id: string; name: string; unit: string; pricing: 'per_unit' | 'packs';
  price_cents: number; min_qty: number; deal?: { qty: number; price_cents: number } | null;
  packs: { qty: number; label?: string; price_cents: number }[];
  option_groups: { key: string; label: string; choices: { label: string; extra_cents?: number }[] }[];
  design_modes: string[]; text_max: number; templates: { name: string }[]; requires_proof: boolean;
};

export type LineIn = { count: number; pack?: number | null; choices?: Record<string, string>; design?: any };

export type Priced = {
  units: number; quantity: number; unit_price_cents: number; total_cents: number;
  pack_qty: number | null; pack_label: string; choices: Record<string, string>; design: any;
};

const num = (v: unknown, lo: number, hi: number, def: number) => {
  const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x * 100) / 100)) : def;
};
// Text style the customer chose: font (a Google Fonts family name), color (hex), size, and position (photo uploads).
function textStyle(t: any) {
  t = t || {};
  const old: Record<string, string> = { dark: '#1E1712', white: '#FFFFFF', red: '#D8342A', gold: '#B8860B' };
  const color = typeof t.color === 'string' && /^#[0-9a-f]{6}$/i.test(t.color) ? t.color.toUpperCase() : (old[t.color] || '#1E1712');
  const font = typeof t.font === 'string' && /^[A-Za-z0-9 ]{1,60}$/.test(t.font) ? t.font : '';
  return { font, color, s: num(t.s, 0.4, 3, 1), x: num(t.x, -45, 45, 0), y: num(t.y, -45, 45, 30) };
}

function background(b: any) {
  b = b || {};
  const hex = (v: unknown, def: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : def);
  return { type: ['solid', 'gradient'].includes(b.type) ? b.type : 'none', c1: hex(b.c1, '#FFFFFF'), c2: hex(b.c2, '#FFC931'), angle: num(b.angle, 0, 360, 135) };
}

const d0 = (line: LineIn) => (line.design || {}) as any;
const ARTWORK_PATH = /^artwork\/[A-Za-z0-9/_-]+\.(png|jpe?g|webp|heic|heif|pdf)$/;

/** Returns the priced line, or throws an Error with a customer-friendly message. */
export function priceLine(p: Product, line: LineIn): Priced {
  const count = Number(line.count);
  if (!Number.isInteger(count) || count < 1 || count > 5000) throw new Error(`Quantity for ${p.name} is not valid.`);

  // options: every group needs a valid choice; extras are per piece
  let extras = 0;
  const choices: Record<string, string> = {};
  for (const g of p.option_groups || []) {
    const picked = String(line.choices?.[g.key] ?? '');
    const c = g.choices.find((x) => x.label === picked);
    if (!c) throw new Error(`Choose a ${g.label.toLowerCase()} for ${p.name}.`);
    extras += c.extra_cents || 0;
    choices[g.label] = c.label;
  }

  // design
  let design: any = null;
  const modes = p.design_modes || [];
  if (modes.length) {
    const d = line.design || {};
    const text = typeof d.text === 'string' ? d.text.trim().slice(0, p.text_max || 60) : '';
    if (!modes.includes(d.mode)) throw new Error(`Choose a design for ${p.name}.`);
    if (d.mode === 'text') {
      if (!text) throw new Error(`Enter the text for ${p.name}.`);
      design = { mode: 'text', text, tfit: textStyle(d.tfit) };
    } else if (d.mode === 'upload') {
      if (typeof d.path !== 'string' || !ARTWORK_PATH.test(d.path)) throw new Error(`Upload your logo for ${p.name}.`);
      const f = d.fit || {};
      const fit = { s: num(f.s, 0.2, 4, 1), x: num(f.x, -60, 60, 0), y: num(f.y, -60, 60, 0), r: num(f.r, -180, 180, 0) };
      design = { mode: 'upload', path: d.path, file_name: String(d.file_name || '').slice(0, 120), text, fit, tfit: textStyle(d.tfit) };
    } else if (d.mode === 'template') {
      const t = (p.templates || []).find((x) => x.name === d.template);
      if (!t) throw new Error(`Pick a design for ${p.name}.`);
      design = { mode: 'template', template: t.name, text, tfit: textStyle(d.tfit) };
    }
  }

  if (design) design.bg = background(d0(line).bg);

  if (p.pricing === 'packs') {
    const pk = p.packs?.[Number(line.pack)];
    if (!pk) throw new Error(`Choose a pack size for ${p.name}.`);
    const each = pk.price_cents + extras * pk.qty;
    return { units: pk.qty * count, quantity: count, unit_price_cents: each, total_cents: each * count,
      pack_qty: pk.qty, pack_label: pk.label || `${pk.qty} ${p.unit}s`, choices, design };
  }
  if (count < p.min_qty) throw new Error(`${p.name} has a minimum of ${p.min_qty}.`);
  const each = p.price_cents + extras;
  let total = each * count;
  const deal = p.deal;
  if (deal && Number.isInteger(deal.qty) && deal.qty > 1 && Number.isInteger(deal.price_cents) && deal.price_cents >= 0) {
    // e.g. 4 sheets for $25: full groups at the deal price, the rest at the single price
    total = Math.floor(count / deal.qty) * (deal.price_cents + extras * deal.qty) + (count % deal.qty) * each;
  }
  return { units: count, quantity: count, unit_price_cents: Math.round(total / count), total_cents: total,
    pack_qty: null, pack_label: '', choices, design };
}

/** Only goodie bags count toward the "free delivery on 100+ bags" rule and per-bag shipping. */
export function deliveryCents(s: Settings, method: 'local' | 'shipping', bags: number, subtotal: number): number {
  if (method === 'local') {
    const free = bags >= s.free_delivery_min_bags || (s.free_delivery_min_cents > 0 && subtotal >= s.free_delivery_min_cents);
    return free ? 0 : s.local_delivery_fee_cents;
  }
  return s.shipping_base_cents + s.shipping_per_bag_cents * bags;
}

export function isLocalZip(s: Settings, zip: string): boolean {
  const z = (zip || '').trim();
  return /^\d{5}(-\d{4})?$/.test(z) && s.local_zip_prefixes.some((p) => z.startsWith(p));
}
