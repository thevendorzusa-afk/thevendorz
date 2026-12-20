// Data + cart for The Vendorz. Exposes window.VZ.
(function () {
  var cfg = window.VZ_CONFIG || {};
  var DEMO = !cfg.SUPABASE_URL;
  var ORDERING = cfg.ORDERING_OPEN !== false;
  var SUPABASE_ESM = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

  // ── storage that never throws ──
  var mem = {};
  var store = {
    get: function (k) { try { var v = localStorage.getItem(k); return v === null ? mem[k] : v; } catch (e) { return mem[k]; } },
    set: function (k, v) { mem[k] = v; try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) {} }
  };

  // ── supabase client (lazy) ──
  var clientPromise = null;
  function client() {
    if (DEMO) return Promise.reject(new Error('Preview mode: no database connected'));
    if (!clientPromise) {
      clientPromise = import(SUPABASE_ESM).then(function (m) {
        return m.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      });
    }
    return clientPromise;
  }

  // ── catalog ──
  var catalogPromise = null;
  function getCatalog() {
    if (catalogPromise) return catalogPromise;
    if (DEMO) {
      var d = JSON.parse(JSON.stringify(window.VZ_DEMO));
      d.seasons = d.seasons.filter(function (s) { return s.status !== 'hidden'; });
      catalogPromise = Promise.resolve(normalize(d));
      return catalogPromise;
    }
    catalogPromise = client().then(function (sb) {
      return Promise.all([
        sb.from('settings').select('*').eq('id', 1).single(),
        sb.from('seasons').select('*').neq('status', 'hidden').order('sort'),
        sb.from('products').select('*').eq('active', true).order('sort')
      ]);
    }).then(function (r) {
      for (var i = 0; i < r.length; i++) if (r[i].error) throw r[i].error;
      return normalize({ settings: r[0].data, seasons: r[1].data, products: r[2].data });
    });
    catalogPromise.catch(function () { catalogPromise = null; });
    return catalogPromise;
  }
  function normalize(d) {
    var today = new Date().toISOString().slice(0, 10);
    d.seasons.forEach(function (s) {
      s.closed = s.status === 'open' && s.order_deadline && s.order_deadline < today;
      s.orderable = s.status === 'open' && !s.closed;
      s.products = d.products.filter(function (p) { return p.season_id === s.id; });
    });
    d.featured = d.seasons.filter(function (s) { return s.is_featured; })[0] ||
                 d.seasons.filter(function (s) { return s.orderable; })[0] || d.seasons[0] || null;
    d.productById = {};
    d.products.forEach(function (p) {
      ['packs', 'option_groups', 'templates'].forEach(function (k) { if (!Array.isArray(p[k])) p[k] = []; });
      if (!Array.isArray(p.design_modes)) p.design_modes = [];
      p.unit = p.unit || 'bag'; p.pricing = p.pricing || 'per_unit';
      p.showPrice = ORDERING || !!p.price_visible;
      p.custom = p.pricing === 'packs' || p.option_groups.length > 0 || p.design_modes.length > 0;
      p.season = d.seasons.filter(function (s) { return s.id === p.season_id; })[0];
      d.productById[p.id] = p;
    });
    return d;
  }

  // ── money + pricing (display only; the server recalculates — keep in sync with supabase/functions/_shared/pricing.ts) ──
  function money(c) {
    var v = (c || 0) / 100;
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function plural(unit, n) { return n === 1 ? unit : (/(s|x|ch|sh)$/.test(unit) ? unit + 'es' : unit + 's'); }
  // line: {count, pack, choices: {groupKey: label}, design}
  function priceLine(p, line) {
    var count = parseInt(line.count, 10);
    if (!count || count < 1) throw new Error('Quantity is not valid.');
    var extras = 0, choices = {};
    (p.option_groups || []).forEach(function (g) {
      var picked = (line.choices || {})[g.key];
      var c = g.choices.filter(function (x) { return x.label === picked; })[0];
      if (!c) throw new Error('Choose a ' + g.label.toLowerCase() + '.');
      extras += c.extra_cents || 0; choices[g.label] = c.label;
    });
    var d = line.design, modes = p.design_modes || [];
    if (modes.length) {
      if (!d || modes.indexOf(d.mode) < 0) throw new Error('Choose a design.');
      if (d.mode === 'text' && !(d.text || '').trim()) throw new Error('Enter your text.');
      if (d.mode === 'upload' && !d.path) throw new Error('Upload your logo.');
      if (d.mode === 'template' && !(p.templates || []).some(function (t) { return t.name === d.template; })) throw new Error('Pick a design.');
    }
    if (p.pricing === 'packs') {
      var pk = (p.packs || [])[line.pack];
      if (!pk) throw new Error('Choose a pack size.');
      var each = pk.price_cents + extras * pk.qty;
      return { units: pk.qty * count, quantity: count, each: each, total: each * count, pack: pk, packLabel: pk.label || pk.qty + ' ' + plural(p.unit, pk.qty), choices: choices, design: modes.length ? d : null };
    }
    if (count < p.min_qty) throw new Error('Minimum is ' + p.min_qty + '.');
    var e2 = p.price_cents + extras, tot = e2 * count, dl = p.deal;
    if (dl && dl.qty > 1) tot = Math.floor(count / dl.qty) * (dl.price_cents + extras * dl.qty) + (count % dl.qty) * e2;
    return { units: count, quantity: count, each: e2, total: tot, saved: e2 * count - tot, pack: null, packLabel: '', choices: choices, design: modes.length ? d : null };
  }
  function fromPrice(p) {
    if (p.pricing === 'packs') {
      var ps = (p.packs || []).slice().sort(function (a, b) { return a.price_cents - b.price_cents; });
      return ps.length ? { cents: ps[0].price_cents, label: 'for ' + (ps[0].label || ps[0].qty + ' ' + plural(p.unit, ps[0].qty)) } : { cents: 0, label: '' };
    }
    return { cents: p.price_cents, label: '/ ' + p.unit + (p.deal && p.deal.qty > 1 ? ' · ' + p.deal.qty + ' for ' + money(p.deal.price_cents) : '') };
  }
  function deliveryCents(s, method, bags, subtotal) {
    if (method === 'local') {
      var free = bags >= s.free_delivery_min_bags || (s.free_delivery_min_cents > 0 && subtotal >= s.free_delivery_min_cents);
      return free ? 0 : s.local_delivery_fee_cents;
    }
    return s.shipping_base_cents + s.shipping_per_bag_cents * bags;
  }
  function isLocalZip(s, zip) {
    zip = (zip || '').trim();
    return /^\d{5}(-\d{4})?$/.test(zip) && s.local_zip_prefixes.some(function (p) { return zip.indexOf(p) === 0; });
  }
  function fmtDate(iso, opts) {
    if (!iso) return '';
    var d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
    return d.toLocaleDateString('en-US', opts || { month: 'short', day: 'numeric' });
  }
  function designText(d) {
    if (!d) return '';
    if (d.mode === 'text') return 'Text: “' + d.text + '”';
    if (d.mode === 'upload') return 'Your logo' + (d.file_name ? ' (' + d.file_name + ')' : '') + (d.text ? ' + “' + d.text + '”' : '');
    if (d.mode === 'template') return 'Design: ' + d.template + (d.text ? ' with “' + d.text + '”' : '');
    return '';
  }

  // ── cart: array of lines {key, product_id, count, pack, choices, design} ──
  var CART_KEY = 'vz_cart_v2';
  var listeners = [];
  function readCart() { try { var c = JSON.parse(store.get(CART_KEY) || '[]'); return Array.isArray(c) ? c : []; } catch (e) { return []; } }
  function writeCart(c) { store.set(CART_KEY, JSON.stringify(c)); listeners.forEach(function (fn) { fn(c); }); }
  var cart = {
    items: readCart,
    find: function (key) { return readCart().filter(function (l) { return l.key === key; })[0] || null; },
    // simple products use the product id as the key, so "Add" again updates the same line
    put: function (line) {
      var c = readCart(), i = -1;
      line.key = line.key || (line.product_id + '-' + Date.now().toString(36));
      c.forEach(function (l, j) { if (l.key === line.key) i = j; });
      if (i >= 0) c[i] = line; else c.push(line);
      writeCart(c); return line.key;
    },
    setCount: function (key, n) {
      n = Math.max(0, Math.min(5000, parseInt(n, 10) || 0));
      var c = readCart().map(function (l) { if (l.key === key) l.count = n; return l; }).filter(function (l) { return l.count > 0; });
      writeCart(c);
    },
    remove: function (key) { writeCart(readCart().filter(function (l) { return l.key !== key; })); },
    clear: function () { writeCart([]); },
    onChange: function (fn) { listeners.push(fn); },
    // resolve against the catalog, dropping things no longer for sale
    lines: function (cat) {
      var out = [];
      readCart().forEach(function (l) {
        var p = cat.productById[l.product_id];
        if (!p || !p.season || !p.season.orderable) return;
        var priced = null, error = '';
        try { priced = priceLine(p, l); } catch (e) { error = e.message; }
        out.push({ key: l.key, line: l, product: p, priced: priced, error: error,
          total: priced ? priced.total : 0, units: priced ? priced.units : 0 });
      });
      return out;
    },
    bags: function (lines) { return lines.reduce(function (n, l) { return n + (l.product.unit === 'bag' ? l.units : 0); }, 0); },
    prune: function (cat) {
      var c = readCart(), keep = c.filter(function (l) { var p = cat.productById[l.product_id]; return p && p.season && p.season.orderable; });
      if (keep.length !== c.length) writeCart(keep);
    }
  };
  window.addEventListener('storage', function (e) { if (e.key === CART_KEY) listeners.forEach(function (fn) { fn(readCart()); }); });

  // ── artwork upload ──
  function uploadArtwork(file) {
    if (file.size > 10 * 1024 * 1024) return Promise.reject(new Error('That file is too big. The limit is 10 MB.'));
    if (DEMO) return new Promise(function (r) { setTimeout(function () { r({ path: 'artwork/demo/' + Date.now() + '.png', file_name: file.name, demo: true }); }, 600); });
    var fd = new FormData(); fd.append('file', file);
    return fetch(cfg.SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/upload-artwork', {
      method: 'POST', headers: { apikey: cfg.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + cfg.SUPABASE_ANON_KEY }, body: fd
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.path) throw new Error(j.error || 'Upload failed.'); return j; });
    });
  }

  // ── checkout ──
  function checkout(payload) {
    if (!ORDERING) return Promise.reject(new Error('Online ordering is coming soon. Please call or WhatsApp (646) 770-1541.'));
    // Safety: never fake a successful payment on the real website.
    if (DEMO && /(^|\.)thevendorz\.com$/.test(location.hostname)) {
      return Promise.reject(new Error('Online payment is not switched on yet. Please call or WhatsApp (646) 770-1541 to place your order.'));
    }
    if (DEMO) {
      return new Promise(function (res) {
        setTimeout(function () { res({ url: 'order-success.html?order=VZ-DEMO&demo=1', order_number: 'VZ-DEMO' }); }, 700);
      });
    }
    return fetch(cfg.SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/create-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + cfg.SUPABASE_ANON_KEY },
      body: JSON.stringify(payload)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || !j.url) throw new Error(j.error || 'Something went wrong. Please try again.');
        return j;
      });
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  window.VZ = {
    DEMO: DEMO, ORDERING: ORDERING, cfg: cfg, client: client, getCatalog: getCatalog, cart: cart, checkout: checkout, uploadArtwork: uploadArtwork,
    money: money, priceLine: priceLine, fromPrice: fromPrice, plural: plural, designText: designText,
    deliveryCents: deliveryCents, isLocalZip: isLocalZip, fmtDate: fmtDate, esc: esc, store: store
  };
})();
