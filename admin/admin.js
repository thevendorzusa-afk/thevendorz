// The Vendorz admin: orders, seasons & products, delivery settings.
(function () {
  var VZ = window.VZ, esc = VZ.esc, money = VZ.money;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  var STATUS = {
    pending_payment: 'Unpaid', paid: 'New — paid', proof_sent: 'Proof sent', approved: 'Proof approved', packing: 'In production', ready: 'Ready',
    out_for_delivery: 'Out for delivery', shipped: 'Shipped', delivered: 'Delivered',
    cancelled: 'Cancelled', refunded: 'Refunded'
  };
  var FILTERS = {
    todo: ['paid', 'proof_sent', 'approved', 'packing', 'ready', 'out_for_delivery'], paid: ['paid'], proofs: ['proof_sent'], packing: ['approved', 'packing', 'ready'],
    sent: ['out_for_delivery', 'shipped'], done: ['delivered'], unpaid: ['pending_payment', 'cancelled', 'refunded'], all: null
  };
  var COLORS = ['pink', 'sun', 'mint', 'tomato', 'blue'];

  function img(u) { return !u ? '' : /^(https?:|\/|data:)/.test(u) ? u : '../' + u; }
  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 2600); }
  function dollars(c) { return ((c || 0) / 100).toFixed(2); }
  function cents(v) { return Math.round(parseFloat(v || 0) * 100); }
  function slugify(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function today() { return new Date().toISOString().slice(0, 10); }
  function addr(a) { if (!a) return ''; return [a.line1, a.line2, [a.city, a.state].filter(Boolean).join(', ') + ' ' + (a.postal_code || '')].filter(function (x) { return x && x.trim(); }).join('\n'); }

  function itemLabel(i) {
    var q = i.pack_qty ? i.quantity + ' × ' + (i.pack_label || i.pack_qty + ' ' + (i.unit || '')) : i.quantity + (i.unit && i.unit !== 'bag' ? ' ' + VZ.plural(i.unit, i.quantity) : ' ×');
    return q + ' ' + i.product_name;
  }
  function itemDetails(i) {
    var out = [];
    Object.keys(i.choices || {}).forEach(function (k) { out.push(k + ': ' + i.choices[k]); });
    var d = i.design;
    if (d) {
      if (d.mode === 'text') out.push('Text: “' + d.text + '”');
      if (d.mode === 'template') out.push('Design: ' + d.template + (d.text ? ' — “' + d.text + '”' : ''));
      if (d.mode === 'upload') {
        out.push('Customer logo' + (d.file_name ? ' (' + d.file_name + ')' : '') + (d.text ? ' + “' + d.text + '”' : ''));
        var f = d.fit;
        var tf = d.tfit;
        if (tf && d.text) out.push('Text placement: ' + Math.round(tf.x) + '% across, ' + Math.round(tf.y) + '% from center vertically');
        if (f && (Math.round(f.s * 100) !== 100 || f.r || Math.round(f.x) || Math.round(f.y))) out.push('Logo placement: size ' + Math.round(f.s * 100) + '%, rotated ' + (f.r || 0) + '°, moved ' + Math.round(f.x || 0) + '% across, ' + Math.round(f.y || 0) + '% down');
      }
    }
    if (d && d.bg && d.bg.type === 'solid') out.push('Background: solid ' + d.bg.c1);
    if (d && d.bg && d.bg.type === 'gradient') out.push('Background: gradient ' + d.bg.c1 + ' to ' + d.bg.c2 + ', ' + d.bg.angle + '°');
    if (d && d.tfit && d.text) out.push('Text style: font ' + (d.tfit.font || 'standard') + ', color ' + String(d.tfit.color) + ', size ' + Math.round((d.tfit.s || 1) * 100) + '%');
    return out;
  }

  // ─────────────────────────── data layer ───────────────────────────
  var api;
  if (VZ.DEMO) {
    var D = JSON.parse(JSON.stringify(window.VZ_DEMO));
    var P = D.products.filter(function (x) { return x.pricing !== 'packs' && !(x.design_modes || []).length; });
    var people = [
      ['Rivky Klein', 'Bnei Yosef', 'local', '11230', 'paid', 160],
      ['Moshe Gold', 'Ohel Torah', 'local', '11219', 'packing', 120],
      ['Chani Weiss', 'Yeshiva Darchei Noam', 'shipping', '08701', 'paid', 75],
      ['Yossi Friedman', '', 'local', '11204', 'out_for_delivery', 50],
      ['Leah Stern', 'Camp Simcha', 'shipping', '10952', 'shipped', 200],
      ['Dovid Rosen', 'Agudas Yisroel', 'local', '11223', 'delivered', 90],
      ['Sara Katz', '', 'local', '11210', 'pending_payment', 50],
      ['Mendy Levy', 'Beth Shalom', 'shipping', '33139', 'ready', 100]
    ];
    var now = Date.now();
    var sticker = D.products.filter(function (x) { return x.pricing === 'packs'; });
    D.orders = people.map(function (p, i) {
      var prod = P[i % P.length], qty = p[5], sub = prod.price_cents * qty;
      var del = VZ.deliveryCents(D.settings, p[2], qty);
      var created = new Date(now - (i * 26 + 3) * 3600e3).toISOString();
      return {
        id: 'o' + i, order_number: 'VZ-' + (1011 - i), status: p[4], customer_name: p[0], organization: p[1],
        email: p[0].split(' ')[0].toLowerCase() + '@example.com', phone: '(718) 555-01' + (10 + i),
        delivery_method: p[2], needed_by: new Date(now + (i * 3 - 2) * 86400e3).toISOString().slice(0, 10),
        notes: i === 0 ? 'Nut-free please. Deliver to the side door.' : '', total_bags: qty,
        subtotal_cents: sub, delivery_cents: del, total_cents: sub + del, amount_paid_cents: p[4] === 'pending_payment' ? null : sub + del,
        ship_name: p[0], ship_address: { line1: (100 + i * 37) + ' Ocean Pkwy', line2: '', city: p[2] === 'local' ? 'Brooklyn' : 'Lakewood', state: p[2] === 'local' ? 'NY' : 'NJ', postal_code: p[3], country: 'US' },
        tracking_carrier: p[4] === 'shipped' ? 'UPS' : '', tracking_number: p[4] === 'shipped' ? '1Z999AA10123456784' : '',
        admin_notes: '', created_at: created, paid_at: p[4] === 'pending_payment' ? null : created,
        order_items: [{ product_name: prod.name, unit: prod.unit, season_name: (D.seasons.filter(function (s) { return s.id === prod.season_id; })[0] || {}).name, unit_price_cents: prod.price_cents, quantity: qty, total_units: qty, choices: {}, design: null, line_total_cents: sub }]
      };
    });
    // a few custom Purim orders (sample data for the preview only)
    var customs = D.products.filter(function (x) { return (x.design_modes || []).length; });
    var stk = customs.filter(function (x) { return x.unit === 'sheet'; })[0] || customs[0];
    var rib = customs.filter(function (x) { return x.unit === 'yard'; })[0] || customs[0];
    [['Esty Brach', 'Bais Yaakov', 'paid', stk, 5, {}, { mode: 'text', text: 'Purim Sameach from the Brach Family', tfit: { font: 'Great Vibes', color: '#5E17EB', s: 1.2, x: 0, y: 0 }, bg: { type: 'gradient', c1: '#FFDE59', c2: '#FF66C4', angle: 135 } }],
     ['Avi Schwartz', '', 'proof_sent', rib, 1, { 'Width': '1"', 'Ribbon color': 'Gold' }, { mode: 'upload', path: 'artwork/demo/logo.png', file_name: 'schwartz-logo.png', text: '' }],
     ['Malky Gross', 'Ahavas Chesed', 'paid', stk, 2, {}, { mode: 'upload', path: 'artwork/demo/logo.png', file_name: 'ahavas-chesed.png', text: 'Purim Sameach', fit: { s: 0.9, x: 0, y: -8, r: 0 }, tfit: { font: 'Pacifico', color: '#FFFFFF', s: 1.1, x: 0, y: 28 }, bg: { type: 'solid', c1: '#004AAD' } }],
     ['Tzivia Roth', 'Kehilas Yaakov', 'approved', stk, 4, {}, { mode: 'template', template: 'Happy Purim crown', text: 'The Roths' }]
    ].forEach(function (c, i) {
      var prod = c[3], count = c[4], item;
      if (prod.pricing === 'packs') {
        var pk = prod.packs[0], extra = 0;
        prod.option_groups.forEach(function (g) { var ch = g.choices.filter(function (x) { return x.label === c[5][g.label]; })[0]; extra += ch ? ch.extra_cents || 0 : 0; });
        var each = pk.price_cents + extra * pk.qty;
        item = { unit_price_cents: each, quantity: count, pack_qty: pk.qty, pack_label: pk.label, total_units: pk.qty * count, line_total_cents: each * count };
      } else {
        var pr = VZ.priceLine(prod, { count: count, choices: {}, design: c[6] });
        item = { unit_price_cents: Math.round(pr.total / count), quantity: count, total_units: count, line_total_cents: pr.total };
      }
      var tot = item.line_total_cents, del = VZ.deliveryCents(D.settings, 'local', 0, tot);
      var created = new Date(now - (i * 9 + 1) * 3600e3).toISOString();
      D.orders.unshift({ id: 'c' + i, order_number: 'VZ-' + (1015 - i), status: c[2], needs_proof: true, proof_url: c[2] === 'paid' ? '' : 'https://drive.google.com/example-proof',
        customer_name: c[0], organization: c[1], email: c[0].split(' ')[0].toLowerCase() + '@example.com', phone: '(347) 555-02' + (20 + i),
        delivery_method: 'local', needed_by: new Date(now + (10 + i) * 86400e3).toISOString().slice(0, 10), notes: '', total_bags: 0,
        subtotal_cents: tot, delivery_cents: del, total_cents: tot + del, amount_paid_cents: tot + del,
        ship_name: c[0], ship_address: { line1: (400 + i * 11) + ' Avenue J', city: 'Brooklyn', state: 'NY', postal_code: '11230', country: 'US' },
        tracking_carrier: '', tracking_number: '', admin_notes: '', created_at: created, paid_at: created,
        order_items: [Object.assign({ product_id: prod.id, product_name: prod.name, unit: prod.unit, season_name: 'Purim', choices: c[5], design: c[6] }, item)] });
    });
    var later = function (v) { return new Promise(function (r) { setTimeout(function () { r(JSON.parse(JSON.stringify(v))); }, 120); }); };
    api = {
      session: function () { return later({ email: 'you@thevendorz.com' }); },
      orders: function () { return later(D.orders); },
      updateOrder: function (id, patch) { var o = D.orders.filter(function (x) { return x.id === id; })[0]; Object.assign(o, patch); return later(o); },
      seasons: function () { return later(D.seasons.slice().sort(function (a, b) { return a.sort - b.sort; })); },
      products: function () { return later(D.products.slice().sort(function (a, b) { return a.sort - b.sort; })); },
      saveSeason: function (s) {
        if (s.is_featured) D.seasons.forEach(function (x) { x.is_featured = false; });
        if (s.id) Object.assign(D.seasons.filter(function (x) { return x.id === s.id; })[0], s);
        else { s.id = 'season-' + Date.now(); D.seasons.push(s); }
        return later(s);
      },
      deleteSeason: function (id) { D.seasons = D.seasons.filter(function (x) { return x.id !== id; }); D.products = D.products.filter(function (p) { return p.season_id !== id; }); return later(true); },
      saveProduct: function (p) {
        if (p.id) Object.assign(D.products.filter(function (x) { return x.id === p.id; })[0], p);
        else { p.id = 'product-' + Date.now(); D.products.push(p); }
        return later(p);
      },
      deleteProduct: function (id) { D.products = D.products.filter(function (x) { return x.id !== id; }); return later(true); },
      settings: function () { return later(D.settings); },
      saveSettings: function (s) { Object.assign(D.settings, s); return later(D.settings); },
      upload: function (file) { return new Promise(function (r) { var fr = new FileReader(); fr.onload = function () { r(fr.result); }; fr.readAsDataURL(file); }); },
      artworkUrl: function () {
        // preview mode: a sample logo stands in for the customer's file
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#1D2B5C"/><circle cx="150" cy="120" r="70" fill="#FFC931"/><text x="150" y="245" font-family="Georgia,serif" font-size="34" fill="#fff" text-anchor="middle">SAMPLE LOGO</text></svg>';
        return Promise.resolve('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
      },
      signOut: function () { toast('Preview mode: nothing to sign out of.'); return later(true); }
    };
  } else {
    var sbp = VZ.client();
    var q = function (fn) { return sbp.then(fn).then(function (r) { if (r && r.error) throw r.error; return r ? r.data : null; }); };
    api = {
      session: function () {
        return sbp.then(function (sb) { return sb.auth.getSession(); }).then(function (r) {
          var u = r.data.session && r.data.session.user;
          if (!u) return null;
          return q(function (sb) { return sb.rpc('is_admin'); }).then(function (ok) { return ok ? u : { notAdmin: true, email: u.email }; });
        });
      },
      sendLink: function (email) {
        return sbp.then(function (sb) { return sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: location.href.split('#')[0], shouldCreateUser: true } }); })
          .then(function (r) { if (r.error) throw r.error; });
      },
      orders: function () { return q(function (sb) { return sb.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(1000); }); },
      updateOrder: function (id, patch) { return q(function (sb) { return sb.from('orders').update(patch).eq('id', id).select('*, order_items(*)').single(); }); },
      seasons: function () { return q(function (sb) { return sb.from('seasons').select('*').order('sort'); }); },
      products: function () { return q(function (sb) { return sb.from('products').select('*').order('sort'); }); },
      saveSeason: function (s) {
        var go = function () { return q(function (sb) { return s.id ? sb.from('seasons').update(s).eq('id', s.id).select().single() : sb.from('seasons').insert(s).select().single(); }); };
        if (!s.is_featured) return go();
        return q(function (sb) { var u = sb.from('seasons').update({ is_featured: false }).eq('is_featured', true); return s.id ? u.neq('id', s.id) : u; }).then(go);
      },
      deleteSeason: function (id) { return q(function (sb) { return sb.from('seasons').delete().eq('id', id); }); },
      saveProduct: function (p) { return q(function (sb) { return p.id ? sb.from('products').update(p).eq('id', p.id).select().single() : sb.from('products').insert(p).select().single(); }); },
      deleteProduct: function (id) { return q(function (sb) { return sb.from('products').delete().eq('id', id); }); },
      settings: function () { return q(function (sb) { return sb.from('settings').select('*').eq('id', 1).single(); }); },
      saveSettings: function (s) { return q(function (sb) { return sb.from('settings').update(s).eq('id', 1).select().single(); }); },
      upload: function (file) {
        var path = Date.now() + '-' + file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-');
        return sbp.then(function (sb) {
          return sb.storage.from('product-images').upload(path, file, { cacheControl: '31536000', upsert: false }).then(function (r) {
            if (r.error) throw r.error;
            return sb.storage.from('product-images').getPublicUrl(path).data.publicUrl;
          });
        });
      },
      artworkUrl: function (path) {
        return sbp.then(function (sb) { return sb.storage.from('customer-artwork').createSignedUrl(path, 3600); })
          .then(function (r) { if (r.error) throw r.error; return r.data.signedUrl; });
      },
      signOut: function () { return sbp.then(function (sb) { return sb.auth.signOut(); }).then(function () { location.reload(); }); }
    };
  }

  // ─────────────────────────── drawer ───────────────────────────
  var drawer = $('#a-drawer'), back = $('#a-back');
  function openDrawer(title, html) {
    drawerClick = null;
    $('#a-drawer-title').textContent = title; $('#a-drawer-body').innerHTML = html;
    drawer.classList.add('open'); back.classList.add('open'); drawer.setAttribute('aria-hidden', 'false');
    $('#a-drawer-body').scrollTop = 0;
  }
  var drawerClick = null;
  $('#a-drawer-body').addEventListener('click', function (e) { if (drawerClick) drawerClick(e); });
  function closeDrawer() { drawer.classList.remove('open'); back.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); }
  back.addEventListener('click', closeDrawer);
  drawer.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeDrawer(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

  // ─────────────────────────── tabs ───────────────────────────
  function showTab(name) {
    $$('#a-tabs [data-tab]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.tab === name); });
    ['orders', 'catalog', 'settings'].forEach(function (t) { $('#tab-' + t).hidden = t !== name; });
    if (name === 'catalog') loadCatalog();
    if (name === 'settings') loadSettings();
    try { history.replaceState(null, '', '#' + name); } catch (e) {}
  }
  $('#a-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });

  // ─────────────────────────── orders ───────────────────────────
  var orders = [], filter = 'todo', search = '';
  function loadOrders() {
    return api.orders().then(function (o) { orders = o || []; renderOrders(); })
      .catch(function (e) { toast('Could not load orders: ' + e.message); });
  }
  function visibleOrders() {
    var allowed = FILTERS[filter], s = search.toLowerCase();
    return orders.filter(function (o) {
      if (allowed && allowed.indexOf(o.status) < 0) return false;
      if (!s) return true;
      return [o.order_number, o.customer_name, o.organization, o.email, o.phone, o.ship_address && o.ship_address.postal_code]
        .join(' ').toLowerCase().indexOf(s) >= 0;
    });
  }
  function renderOrders() {
    var paid = orders.filter(function (o) { return ['pending_payment', 'cancelled', 'refunded'].indexOf(o.status) < 0; });
    var open = orders.filter(function (o) { return FILTERS.todo.indexOf(o.status) >= 0; });
    var newCount = orders.filter(function (o) { return o.status === 'paid'; }).length;
    $('#cnt-new').textContent = newCount || '';
    var openBags = open.reduce(function (n, o) { return n + (o.total_bags || 0); }, 0);
    $('#kpis').innerHTML =
      '<div class="kpi"><small>New orders</small><b>' + newCount + '</b></div>' +
      '<div class="kpi"><small>Open orders</small><b>' + open.length + '</b></div>' +
      '<div class="kpi"><small>Bags to pack</small><b>' + openBags + '</b></div>' +
      '<div class="kpi"><small>Paid revenue</small><b>' + money(paid.reduce(function (n, o) { return n + (o.amount_paid_cents || o.total_cents); }, 0)) + '</b></div>';

    var list = visibleOrders();
    $('#orders-empty').hidden = list.length > 0;
    var t = today();
    $('#orders-table tbody').innerHTML = list.map(function (o) {
      var items = (o.order_items || []).map(function (i) { return esc(itemLabel(i)) + (i.design ? ' <span class="sub">✎ custom</span>' : ''); }).join('<br>');
      var late = o.needed_by && o.needed_by < t && FILTERS.todo.indexOf(o.status) >= 0;
      return '<tr data-id="' + esc(o.id) + '" tabindex="0">' +
        '<td><span class="num">' + esc(o.order_number) + '</span><div class="sub">' + VZ.fmtDate(o.created_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '</div></td>' +
        '<td>' + esc(o.customer_name) + (o.organization ? '<div class="sub">' + esc(o.organization) + '</div>' : '') + '</td>' +
        '<td>' + items + '</td>' +
        '<td>' + (o.delivery_method === 'local' ? 'Local' : 'Ship') + '<div class="sub">' + esc(o.ship_address ? (o.ship_address.city || '') + ' ' + (o.ship_address.postal_code || '') : '') + '</div></td>' +
        '<td' + (late ? ' class="late"' : '') + '>' + (o.needed_by ? VZ.fmtDate(o.needed_by, { weekday: 'short', month: 'short', day: 'numeric' }) : '—') + '</td>' +
        '<td class="r"><b>' + money(o.total_cents) + '</b></td>' +
        '<td><span class="st st-' + o.status + '">' + STATUS[o.status] + '</span></td></tr>';
    }).join('');
  }
  $('#order-filter').addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]'); if (!b) return;
    filter = b.dataset.f; $$('#order-filter button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    renderOrders();
  });
  $('#order-search').addEventListener('input', function (e) { search = e.target.value; renderOrders(); });
  $('#refresh').addEventListener('click', function () { loadOrders().then(function () { toast('Orders refreshed'); }); });
  $('#orders-table').addEventListener('click', function (e) { var tr = e.target.closest('tr[data-id]'); if (tr) openOrder(tr.dataset.id); });
  $('#orders-table').addEventListener('keydown', function (e) { var tr = e.target.closest('tr[data-id]'); if (tr && e.key === 'Enter') openOrder(tr.dataset.id); });

  function openOrder(id) {
    var o = orders.filter(function (x) { return x.id === id; })[0]; if (!o) return;
    var wa = String(o.phone || '').replace(/\D/g, ''); if (wa.length === 10) wa = '1' + wa;
    var steps = ['paid'].concat(o.needs_proof ? ['proof_sent', 'approved'] : [], ['packing', 'ready'],
      o.delivery_method === 'local' ? ['out_for_delivery'] : ['shipped'], ['delivered']);
    var a = addr(o.ship_address);
    openDrawer('Order ' + o.order_number,
      '<div class="a-sec"><h3>Status</h3><div class="status-steps" id="o-steps">' +
        steps.map(function (s) { return '<button type="button" data-s="' + s + '" aria-pressed="' + (o.status === s) + '">' + STATUS[s] + '</button>'; }).join('') +
        '</div>' + (o.status === 'pending_payment' ? '<p class="small muted">Not paid yet. The customer left checkout before paying.</p>' : '') + '</div>' +
      (o.admin_notes ? '<div class="a-note">' + esc(o.admin_notes) + '</div>' : '') +
      '<div class="a-sec"><h3>Items</h3><table class="a-items">' +
        (o.order_items || []).map(function (i, n) {
          var det = itemDetails(i);
          return '<tr><td><b>' + esc(itemLabel(i)) + '</b> <span class="muted small">' + esc(i.season_name || '') + ' · ' + money(i.unit_price_cents) + (i.pack_qty ? ' per pack' : ' each') + '</span>' +
            (det.length ? '<div class="a-design">' + det.map(esc).join('<br>') + '</div>' : '') +
            '<div class="a-actions" style="margin-top:6px">' +
            (i.design && i.design.mode === 'upload' ? '<button type="button" class="btn white small" data-art="' + n + '">Open customer logo</button>' : '') +
            (i.unit === 'sheet' && i.design ? '<button type="button" class="btn small" data-sheet="' + n + '">Preview &amp; print sheet' + (i.quantity > 1 ? 's (' + i.quantity + ')' : '') + '</button>' : '') +
            '</div>' +
            '</td><td>' + money(i.line_total_cents) + '</td></tr>';
        }).join('') +
        '<tr><td>' + (o.delivery_method === 'local' ? 'Local delivery' : 'Shipping') + '</td><td>' + (o.delivery_cents ? money(o.delivery_cents) : 'Free') + '</td></tr>' +
        '<tr><td><b>Total' + (o.total_bags ? ' (' + o.total_bags + ' bags)' : '') + '</b></td><td><b>' + money(o.total_cents) + '</b></td></tr></table>' +
        (o.amount_paid_cents != null ? '<p class="small muted">Paid ' + money(o.amount_paid_cents) + (o.paid_at ? ' on ' + VZ.fmtDate(o.paid_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '') + '</p>' : '') + '</div>' +
      (o.needs_proof ? proofSection(o, wa) : '') +
      '<div class="a-sec"><h3>Customer</h3><dl class="a-kv">' +
        '<dt>Name</dt><dd>' + esc(o.customer_name) + '</dd>' +
        (o.organization ? '<dt>Organization</dt><dd>' + esc(o.organization) + '</dd>' : '') +
        '<dt>Email</dt><dd><a href="mailto:' + esc(o.email) + '?subject=' + encodeURIComponent('Your Vendorz order ' + o.order_number) + '">' + esc(o.email) + '</a></dd>' +
        '<dt>Phone</dt><dd><a href="tel:' + esc(o.phone) + '">' + esc(o.phone) + '</a>' + (wa ? ' · <a href="https://wa.me/' + wa + '" target="_blank" rel="noopener">WhatsApp</a>' : '') + '</dd>' +
        '<dt>Needed by</dt><dd>' + (o.needed_by ? VZ.fmtDate(o.needed_by, { weekday: 'long', month: 'long', day: 'numeric' }) : '—') + '</dd>' +
        (o.notes ? '<dt>Notes</dt><dd>' + esc(o.notes) + '</dd>' : '') + '</dl></div>' +
      '<div class="a-sec"><h3>' + (o.delivery_method === 'local' ? 'Deliver to' : 'Ship to') + '</h3>' +
        (a ? '<div style="white-space:pre-line">' + esc(o.ship_name ? o.ship_name + '\n' : '') + esc(a) + '</div>' +
          '<div class="a-actions"><button class="btn white small" type="button" id="o-copy">Copy address</button>' +
          '<a class="btn white small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a.replace(/\n/g, ', ')) + '">Open in Maps</a></div>'
          : '<p class="muted small">Address appears here once the customer pays.</p>') + '</div>' +
      '<form class="a-sec" id="o-form"><h3>Tracking &amp; notes</h3>' +
        (o.delivery_method === 'shipping' ? '<div class="grid2"><div class="field"><label for="o-carrier">Carrier</label><input id="o-carrier" list="carriers" value="' + esc(o.tracking_carrier) + '"><datalist id="carriers"><option>UPS</option><option>USPS</option><option>FedEx</option></datalist></div>' +
          '<div class="field"><label for="o-track">Tracking number</label><input id="o-track" value="' + esc(o.tracking_number) + '"></div></div>' : '') +
        '<div class="field"><label for="o-notes">Private notes <span>(only you see these)</span></label><textarea id="o-notes" rows="3">' + esc(o.admin_notes) + '</textarea></div>' +
        '<div class="a-actions"><button class="btn pink small" type="submit">Save</button>' +
        (o.status !== 'cancelled' && o.status !== 'refunded' ? '<button class="btn white small" type="button" data-s="cancelled">Mark cancelled</button>' : '') +
        (o.stripe_payment_intent ? '<a class="btn white small" target="_blank" rel="noopener" href="https://dashboard.stripe.com/payments/' + esc(o.stripe_payment_intent) + '">View / refund in Stripe</a>' : '') +
        '</div></form>');

    function save(patch, msg) {
      return api.updateOrder(o.id, patch).then(function (u) {
        Object.assign(o, u); renderOrders(); openOrder(o.id); toast(msg || 'Saved');
      }).catch(function (e) { toast('Save failed: ' + e.message); });
    }
    drawerClick = function (e) {
      var b = e.target.closest('[data-s]');
      if (b) {
        if (b.dataset.s === 'cancelled' && !confirm('Mark ' + o.order_number + ' as cancelled? This does not refund the payment — do that in Stripe.')) return;
        if (b.dataset.s === 'shipped' && !(($('#o-track') || {}).value || o.tracking_number) && !confirm('No tracking number yet. Mark as shipped anyway?')) return;
        var patch = { status: b.dataset.s };
        if ($('#o-track')) { patch.tracking_carrier = $('#o-carrier').value.trim(); patch.tracking_number = $('#o-track').value.trim(); }
        save(patch, 'Marked ' + STATUS[b.dataset.s].toLowerCase());
      }
      var art = e.target.closest('[data-art]');
      if (art) {
        var it = o.order_items[+art.dataset.art];
        var w = window.open('', '_blank');
        api.artworkUrl(it.design.path).then(function (u) { if (w) w.location = u; else location.href = u; })
          .catch(function (x) { if (w) w.close(); toast(x.message); });
      }
      var sh = e.target.closest('[data-sheet]');
      if (sh) openSheet(o, o.order_items[+sh.dataset.sheet]);
      if (e.target.id === 'proof-save') save({ proof_url: $('#proof-url').value.trim() }, 'Proof link saved');
      if (e.target.id === 'o-copy') {
        var text = (o.ship_name ? o.ship_name + '\n' : '') + a;
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('Address copied'); }, function () { prompt('Copy the address:', text.replace(/\n/g, ', ')); });
      }
    };
    $('#o-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var patch = { admin_notes: $('#o-notes').value };
      if ($('#o-track')) { patch.tracking_carrier = $('#o-carrier').value.trim(); patch.tracking_number = $('#o-track').value.trim(); }
      save(patch);
    });
  }

  // ─────────────────────────── sticker sheet print ───────────────────────────
  var OFF_KEY = 'vz_print_offset';
  function getOffset() { try { var o = JSON.parse(localStorage.getItem(OFF_KEY) || '{}'); return { x: +o.x || 0, y: +o.y || 0, sx: +o.sx || 100, sy: +o.sy || 100 }; } catch (e) { return { x: 0, y: 0, sx: 100, sy: 100 }; } }
  function setOffset(o) { try { localStorage.setItem(OFF_KEY, JSON.stringify(o)); } catch (e) {} }
  function productFor(item) {
    var load = products.length ? Promise.resolve(products) : api.products().then(function (p) { products = p || []; return products; });
    return load.then(function (ps) {
      return ps.filter(function (p) { return p.id === item.product_id; })[0] || ps.filter(function (p) { return p.name === item.product_name; })[0] || null;
    });
  }
  function openSheet(o, item) {
    var d = item.design || {};
    Promise.all([productFor(item), d.mode === 'upload' && d.path ? api.artworkUrl(d.path).catch(function () { return ''; }) : Promise.resolve('')]).then(function (r) {
      var prod = r[0], imageUrl = r[1];
      var opts = {
        templateUrl: function (name) { var t = prod && (prod.templates || []).filter(function (x) { return x.name === name; })[0]; return t ? img(t.image_url) : ''; },
        imageUrl: imageUrl
      };
      var view = document.createElement('div');
      view.className = 'vzs-view';
      var off = getOffset(), pages = Math.max(1, Math.min(100, item.quantity || 1));
      view.innerHTML = '<div class="vzs-bar">' +
        '<b>' + esc(o.order_number) + ' · ' + esc(item.product_name) + ' · ' + pages + ' sheet' + (pages > 1 ? 's' : '') + '</b><span class="grow"></span>' +
        '<label><input type="checkbox" id="sh-outline"> Show circle outlines</label>' +
        '<details class="sh-cal"' + (off.x || off.y || off.sx !== 100 || off.sy !== 100 ? ' open' : '') + '><summary>Printer calibration' + (off.x || off.y || off.sx !== 100 || off.sy !== 100 ? ' (adjusted)' : '') + '</summary>' +
        '<label title="Moves everything on the page. Use a minus number to move left">Move right <input type="number" id="sh-x" step="0.005" value="' + off.x + '"> in</label>' +
        '<label title="Use a minus number to move up">Move down <input type="number" id="sh-y" step="0.005" value="' + off.y + '"> in</label>' +
        '<label title="If the left column lines up but the right one is off, your printer stretches or shrinks across the page">Stretch across <input type="number" id="sh-sx" step="0.05" value="' + off.sx + '"> %</label>' +
        '<label title="If the top row lines up but the bottom row is off, your printer stretches or shrinks down the page">Stretch down <input type="number" id="sh-sy" step="0.05" value="' + off.sy + '"> %</label>' +
        '<button class="btn white small" type="button" id="sh-reset">Reset</button></details>' +
        '<button class="btn white small" type="button" id="sh-test">Print alignment test</button>' +
        '<button class="btn small" type="button" id="sh-print">Print ' + pages + ' sheet' + (pages > 1 ? 's' : '') + '</button>' +
        '<button class="icon-btn" type="button" id="sh-close" aria-label="Close">✕</button>' +
        '<p class="vzs-note" style="flex-basis:100%">Layout: ' + esc(VZ.sheet.LAYOUT.name) + '. In the print dialog choose <b>Letter</b> paper, <b>Actual size / 100%</b> (not "Fit to page") and <b>Margins: None</b>. The layout is measured from Koala\'s own template. To check your printer: print the alignment test on plain paper, put it under a Koala sheet and hold both up to a window. Each solid circle should sit on a sticker edge (the dotted rings are 1/32" in and out). If every circle is off the same way, use Move; if the top-left lines up but the far side or bottom drifts, use Stretch (0.1% is about 1/100" across the page). Test again until it matches. Settings are remembered on this computer.</p>' +
        '</div><div class="vzs-scroll"><div class="vzs-fit" id="sh-fit"></div></div>';
      document.body.appendChild(view);
      var printRoot = document.getElementById('vzs-print');
      if (!printRoot) { printRoot = document.createElement('div'); printRoot.id = 'vzs-print'; document.body.appendChild(printRoot); }

      function fit() {
        var box = view.querySelector('.vzs-scroll'), el = view.querySelector('#sh-fit');
        var s = Math.min(1, (box.clientWidth - 40) / 816);
        el.style.transform = 'scale(' + s + ')';
        el.style.height = (1056 * s) + 'px'; el.style.width = (816 * s) + 'px';
      }
      function draw() {
        var clamp = function (v, lo, hi, def) { v = +v; return isFinite(v) && v !== 0 ? Math.max(lo, Math.min(hi, v)) : def; };
        var o2 = { x: clamp(view.querySelector('#sh-x').value, -0.5, 0.5, 0), y: clamp(view.querySelector('#sh-y').value, -0.5, 0.5, 0), sx: clamp(view.querySelector('#sh-sx').value, 95, 105, 100), sy: clamp(view.querySelector('#sh-sy').value, 95, 105, 100) };
        setOffset(o2);
        var outl = view.querySelector('#sh-outline').checked;
        VZ.sheet.sheetHTML(d, Object.assign({}, opts, { pages: 1, outlines: outl, offset: o2 })).then(function (h) { view.querySelector('#sh-fit').innerHTML = h; fit(); });
      }
      function doPrint(test) {
        var o2 = getOffset();
        VZ.sheet.sheetHTML(d, Object.assign({}, opts, { pages: test ? 1 : pages, onlyOutlines: test, outlines: !test && view.querySelector('#sh-outline').checked, offset: o2 })).then(function (h) {
          printRoot.innerHTML = h;
          document.body.classList.add('vzs-printing');
          var imgs = [].slice.call(printRoot.querySelectorAll('img'));
          Promise.all(imgs.map(function (im) { return im.complete ? 0 : new Promise(function (r) { im.onload = im.onerror = r; }); }))
            .then(function () { return document.fonts ? document.fonts.ready : 0; })
            .then(function () { setTimeout(function () { window.print(); }, 50); });
        });
      }
      window.addEventListener('afterprint', function () { document.body.classList.remove('vzs-printing'); printRoot.innerHTML = ''; });
      view.addEventListener('change', function (e) { if (/sh-(x|y|sx|sy|outline)/.test(e.target.id)) draw(); });
      view.addEventListener('click', function (e) {
        if (e.target.id === 'sh-close' || e.target === view) { view.remove(); window.removeEventListener('resize', fit); }
        if (e.target.id === 'sh-reset') { view.querySelector('#sh-x').value = 0; view.querySelector('#sh-y').value = 0; view.querySelector('#sh-sx').value = 100; view.querySelector('#sh-sy').value = 100; draw(); }
        if (e.target.id === 'sh-print') doPrint(false);
        if (e.target.id === 'sh-test') doPrint(true);
      });
      window.addEventListener('resize', fit);
      draw();
    });
  }

  function proofSection(o, wa) {
    var link = o.proof_url || '';
    var msg = 'Hi ' + o.customer_name.split(' ')[0] + ', here is the proof for your Vendorz order ' + o.order_number + ':\n' + (link || '[link]') +
      '\n\nPlease reply "approved" or let us know what to change. Thank you!';
    return '<div class="a-sec"><h3>Proof</h3>' +
      '<p class="small muted">Make the proof, put it somewhere shareable (Google Drive, Dropbox…), paste the link here, then send it and click <b>Proof sent</b>. When they approve, click <b>Proof approved</b>.</p>' +
      '<div class="a-actions" style="align-items:stretch"><input class="input" id="proof-url" placeholder="https://… link to the proof" value="' + esc(link) + '" style="flex:1;min-width:200px;padding:9px 12px">' +
      '<button class="btn white small" type="button" id="proof-save">Save link</button></div>' +
      '<div class="a-actions">' +
        (wa ? '<a class="btn mint small" target="_blank" rel="noopener" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(msg) + '">Send by WhatsApp</a>' : '') +
        '<a class="btn white small" href="mailto:' + esc(o.email) + '?subject=' + encodeURIComponent('Proof for your Vendorz order ' + o.order_number) + '&body=' + encodeURIComponent(msg) + '">Send by email</a>' +
      '</div><p class="small muted">These open WhatsApp or your email with the message filled in. Nothing is sent until you press send there.</p></div>';
  }

  $('#export').addEventListener('click', function () {
    var rows = [['Order', 'Date', 'Status', 'Name', 'Organization', 'Email', 'Phone', 'Items', 'Bags', 'Delivery', 'Needed by', 'Address', 'ZIP', 'Total', 'Tracking', 'Notes']];
    visibleOrders().forEach(function (o) {
      rows.push([o.order_number, (o.created_at || '').slice(0, 10), STATUS[o.status], o.customer_name, o.organization, o.email, o.phone,
        (o.order_items || []).map(function (i) { return [itemLabel(i)].concat(itemDetails(i)).join(' / '); }).join('; '), o.total_bags,
        o.delivery_method, o.needed_by || '', addr(o.ship_address).replace(/\n/g, ', '), o.ship_address ? o.ship_address.postal_code : '',
        dollars(o.total_cents), [o.tracking_carrier, o.tracking_number].filter(Boolean).join(' '), o.notes]);
    });
    var csv = rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'vendorz-orders-' + filter + '-' + today() + '.csv';
    a.click();
  });

  // ─────────────────────────── catalog ───────────────────────────
  var seasons = [], products = [];
  function loadCatalog() {
    return Promise.all([api.seasons(), api.products()]).then(function (r) { seasons = r[0]; products = r[1]; renderCatalog(); })
      .catch(function (e) { toast('Could not load catalog: ' + e.message); });
  }
  function renderCatalog() {
    $('#catalog').innerHTML = seasons.map(function (s) {
      var ps = products.filter(function (p) { return p.season_id === s.id; });
      var label = s.status === 'open' ? 'Open' : s.status === 'coming_soon' ? 'Coming soon' : 'Hidden';
      var expired = s.status === 'open' && s.order_deadline && s.order_deadline < today();
      return '<section class="season-admin c-' + esc(s.color) + '"><header>' +
        '<h3>' + esc(s.name) + '</h3>' + (s.is_featured ? '<span class="pill">★ Featured</span>' : '') +
        '<span class="pill">' + label + '</span>' + (expired ? '<span class="pill late">Deadline passed — closed to orders</span>' : '') +
        (s.order_deadline ? '<span class="small muted">Order by ' + VZ.fmtDate(s.order_deadline, { month: 'short', day: 'numeric', year: 'numeric' }) + '</span>' : '') +
        '<span class="grow"></span>' +
        '<button class="btn white small" data-edit-season="' + esc(s.id) + '">Edit season</button>' +
        '<button class="btn small" data-add-product="' + esc(s.id) + '">+ Product</button></header>' +
        (ps.length ? ps.map(function (p) {
          return '<div class="p-row' + (p.active ? '' : ' off') + '">' +
            (p.image_url ? '<img src="' + esc(img(p.image_url)) + '" alt="">' : '<div class="ph"></div>') +
            '<div><b>' + esc(p.name) + '</b><span class="small muted">' + esc(p.subtitle || '') + (p.active ? '' : ' · hidden') + '</span></div>' +
            (p.pricing === 'packs'
              ? '<span class="hide-sm"><b>' + (p.packs || []).map(function (pk) { return money(pk.price_cents); }).join(' / ') + '</b><span class="small muted">' + (p.packs || []).length + ' packs</span></span>' +
                '<span class="hide-sm small muted">' + ((p.design_modes || []).length ? 'custom' : '') + (p.requires_proof ? ' · proof' : '') + '</span>'
              : '<span class="hide-sm"><b>' + money(p.price_cents) + '</b><span class="small muted">/ ' + esc(p.unit || 'bag') + (p.deal ? ', ' + p.deal.qty + ' for ' + money(p.deal.price_cents) : '') + '</span></span>' +
                '<span class="hide-sm small muted">min ' + p.min_qty + '</span>') +
            '<button class="btn white small" data-edit-product="' + esc(p.id) + '">Edit</button></div>';
        }).join('') : '<p class="small muted" style="padding:16px 18px">No products yet.</p>') +
        '</section>';
    }).join('') || '<p class="muted">No seasons yet. Click "New season" to start.</p>';
  }
  $('#add-season').addEventListener('click', function () { editSeason(null); });
  $('#catalog').addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-edit-season]'))) editSeason(b.dataset.editSeason);
    if ((b = e.target.closest('[data-add-product]'))) editProduct(null, b.dataset.addProduct);
    if ((b = e.target.closest('[data-edit-product]'))) editProduct(b.dataset.editProduct);
  });

  function editSeason(id) {
    var s = seasons.filter(function (x) { return x.id === id; })[0] || { name: '', slug: '', tagline: '', description: '', order_deadline: null, status: 'hidden', is_featured: false, color: 'pink', sort: seasons.length + 1 };
    openDrawer(id ? 'Edit ' + s.name : 'New season',
      '<form class="a-sec" id="season-form" style="gap:14px">' +
        '<div class="field"><label for="se-name">Name</label><input id="se-name" required value="' + esc(s.name) + '" placeholder="Purim"></div>' +
        '<div class="field"><label for="se-tag">Headline <span>(big text on the homepage)</span></label><input id="se-tag" value="' + esc(s.tagline) + '" placeholder="Mishloach manot for the whole shul."></div>' +
        '<div class="field"><label for="se-desc">Description</label><textarea id="se-desc" rows="3">' + esc(s.description) + '</textarea></div>' +
        '<div class="grid2"><div class="field"><label for="se-status">Status</label><select id="se-status">' +
          [['open', 'Open — taking orders'], ['coming_soon', 'Coming soon — shown, no orders'], ['hidden', 'Hidden — not on the site']].map(function (o) { return '<option value="' + o[0] + '"' + (s.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label for="se-deadline">Order deadline <span>(optional; orders close after this day)</span></label><input id="se-deadline" type="date" value="' + esc(s.order_deadline || '') + '"></div></div>' +
        '<div class="grid2"><div class="field"><label for="se-color">Color</label><select id="se-color">' + COLORS.map(function (c) { return '<option' + (s.color === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label for="se-sort">Order on site <span>(1 = first)</span></label><input id="se-sort" type="number" value="' + (s.sort || 0) + '"></div></div>' +
        '<label class="check"><input type="checkbox" id="se-feat"' + (s.is_featured ? ' checked' : '') + '> Feature on the homepage (replaces the current featured season)</label>' +
        '<div class="a-actions"><button class="btn pink" type="submit">Save season</button>' +
        (id ? '<button class="btn white" type="button" id="se-del">Delete</button>' : '') + '</div></form>');
    $('#season-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('#se-name').value.trim();
      var row = {
        name: name, slug: s.slug || slugify(name), tagline: $('#se-tag').value.trim(), description: $('#se-desc').value.trim(),
        status: $('#se-status').value, order_deadline: $('#se-deadline').value || null, color: $('#se-color').value,
        sort: parseInt($('#se-sort').value, 10) || 0, is_featured: $('#se-feat').checked
      };
      if (row.is_featured && row.status === 'hidden' && !confirm('This season is hidden, so it will not show on the homepage. Save anyway?')) return;
      if (id) row.id = id;
      api.saveSeason(row).then(function () { closeDrawer(); toast('Season saved'); return loadCatalog(); })
        .catch(function (e) { toast('Save failed: ' + (/duplicate/.test(e.message) ? 'another season already uses that name' : e.message)); });
    });
    if (id) $('#se-del').addEventListener('click', function () {
      var n = products.filter(function (p) { return p.season_id === id; }).length;
      if (!confirm('Delete "' + s.name + '" and its ' + n + ' product(s)? This cannot be undone. Past orders keep their details. (To take it off the site without deleting, set Status to Hidden.)')) return;
      api.deleteSeason(id).then(function () { closeDrawer(); toast('Season deleted'); return loadCatalog(); }).catch(function (e) { toast('Delete failed: ' + e.message); });
    });
  }

  function editProduct(id, seasonId) {
    var base = { season_id: seasonId, name: '', subtitle: '', description: '', contents: [], unit: 'bag', pricing: 'per_unit', price_cents: 1000, min_qty: 50,
      packs: [], option_groups: [], design_modes: [], text_label: 'Your text', text_max: 60, templates: [], requires_proof: false, deal: null, unit_note: '', price_visible: false,
      badge: '', image_url: '', active: true, sort: products.filter(function (x) { return x.season_id === seasonId; }).length + 1 };
    var p = Object.assign({}, base, JSON.parse(JSON.stringify(products.filter(function (x) { return x.id === id; })[0] || {})));
    var packs = (p.packs || []).slice(), templates = (p.templates || []).slice();
    var groupsText = (p.option_groups || []).map(function (g) {
      return g.label + '\n' + g.choices.map(function (c) { return c.label + (c.extra_cents ? ' | +' + dollars(c.extra_cents) : ''); }).join('\n');
    }).join('\n\n');
    var MODES = [['text', 'Customer types text'], ['upload', 'Customer uploads a logo'], ['template', 'Customer picks one of your designs']];

    openDrawer(id ? 'Edit ' + p.name : 'New product',
      '<form class="a-sec" id="product-form" style="gap:16px">' +
        '<div class="field"><label for="pr-season">Season</label><select id="pr-season">' + seasons.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === p.season_id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="grid2"><div class="field"><label for="pr-name">Name</label><input id="pr-name" required value="' + esc(p.name) + '"></div>' +
          '<div class="field"><label for="pr-sub">Small label <span>(above the name)</span></label><input id="pr-sub" value="' + esc(p.subtitle) + '"></div></div>' +
        '<div class="field"><label for="pr-desc">Description</label><textarea id="pr-desc" rows="2">' + esc(p.description) + '</textarea></div>' +
        '<div class="field"><label for="pr-contents">Bullet points <span>(one per line — what\'s inside, features)</span></label><textarea id="pr-contents" rows="4">' + esc((p.contents || []).join('\n')) + '</textarea></div>' +

        '<h3>Price</h3>' +
        '<div class="grid2"><div class="field"><label for="pr-unit">One piece is called</label><input id="pr-unit" value="' + esc(p.unit) + '" placeholder="bag, sticker, yard…"></div>' +
          '<div class="field"><label for="pr-pricing">Sold</label><select id="pr-pricing"><option value="per_unit"' + (p.pricing === 'per_unit' ? ' selected' : '') + '>By the piece, with a minimum</option><option value="packs"' + (p.pricing === 'packs' ? ' selected' : '') + '>In packs</option></select></div></div>' +
        '<div class="grid2" id="pr-unit-price"><div class="field"><label for="pr-price">Price per piece ($)</label><input id="pr-price" type="number" min="0" step="0.01" value="' + dollars(p.price_cents) + '"></div>' +
          '<div class="field"><label for="pr-min">Minimum order</label><input id="pr-min" type="number" min="1" value="' + p.min_qty + '"></div></div>' +
        '<div class="grid2" id="pr-deal-row"><div class="field"><label for="pr-deal-qty">Multi-buy deal: how many <span>(optional, e.g. 4)</span></label><input id="pr-deal-qty" type="number" min="2" value="' + (p.deal && p.deal.qty ? p.deal.qty : '') + '"></div>' +
          '<div class="field"><label for="pr-deal-price">…for this price ($) <span>(e.g. 25)</span></label><input id="pr-deal-price" type="number" min="0" step="0.01" value="' + (p.deal && p.deal.price_cents != null ? dollars(p.deal.price_cents) : '') + '"></div></div>' +
        '<div class="field"><label for="pr-unit-note">Note next to the price <span>(optional, e.g. "12 stickers per sheet")</span></label><input id="pr-unit-note" value="' + esc(p.unit_note || '') + '"></div>' +
        '<label class="check"><input type="checkbox" id="pr-price-vis"' + (p.price_visible ? ' checked' : '') + '> Show this price on the site even before online ordering opens</label>' +
        '<div id="pr-packs-wrap"><div id="pr-packs" style="display:grid;gap:8px"></div><button type="button" class="btn white small" id="pr-add-pack" style="margin-top:8px">+ Add pack</button></div>' +

        '<h3>Options</h3>' +
        '<div class="field"><label for="pr-groups">Choices the customer picks <span>(option name on its own line, then one choice per line. Blank line between options. Add “| +0.10” to charge 10¢ more per piece.)</span></label>' +
          '<textarea id="pr-groups" rows="7" placeholder="Size &amp; shape&#10;2&quot; round&#10;3&quot; round | +0.10&#10;&#10;Ribbon color&#10;Gold&#10;Silver">' + esc(groupsText) + '</textarea></div>' +

        '<h3>Personalization</h3>' +
        MODES.map(function (m) { return '<label class="check"><input type="checkbox" data-mode="' + m[0] + '"' + (p.design_modes.indexOf(m[0]) >= 0 ? ' checked' : '') + '> ' + m[1] + '</label>'; }).join('') +
        '<div class="grid2"><div class="field"><label for="pr-tlabel">Text box label</label><input id="pr-tlabel" value="' + esc(p.text_label || 'Your text') + '"></div>' +
          '<div class="field"><label for="pr-tmax">Max characters</label><input id="pr-tmax" type="number" min="5" max="300" value="' + (p.text_max || 60) + '"></div></div>' +
        '<div id="pr-tpl-wrap"><b class="small">Your designs (templates)</b><div id="pr-tpls" style="display:grid;gap:8px;margin-top:8px"></div>' +
          '<button type="button" class="btn white small" id="pr-add-tpl" style="margin-top:8px">+ Add design</button></div>' +
        '<label class="check"><input type="checkbox" id="pr-proof"' + (p.requires_proof ? ' checked' : '') + '> Send the customer a proof before making it</label>' +

        '<h3>Display</h3>' +
        '<div class="grid2"><div class="field"><label for="pr-badge">Badge <span>(optional, e.g. "New")</span></label><input id="pr-badge" value="' + esc(p.badge) + '"></div>' +
          '<div class="field"><label for="pr-sort">Position <span>(1 = first)</span></label><input id="pr-sort" type="number" value="' + (p.sort || 0) + '"></div></div>' +
        '<div class="field"><label for="pr-file">Photo</label><div class="img-pick"><img id="pr-img" src="' + esc(img(p.image_url)) + '" alt=""' + (p.image_url ? '' : ' hidden') + '>' +
          '<input id="pr-file" type="file" accept="image/*"></div><span class="small muted" id="pr-up"></span></div>' +
        '<label class="check"><input type="checkbox" id="pr-active"' + (p.active ? ' checked' : '') + '> Show on the website</label>' +
        '<div class="field-err" id="pr-err" hidden></div>' +
        '<div class="a-actions"><button class="btn pink" type="submit">Save product</button>' +
        (id ? '<button class="btn white" type="button" id="pr-del">Delete</button>' : '') + '</div></form>');

    function drawPacks() {
      $('#pr-packs').innerHTML = packs.map(function (pk, i) {
        return '<div class="pack-row" data-i="' + i + '"><input class="input" type="number" min="1" data-k="qty" value="' + (pk.qty || '') + '" aria-label="Pieces in pack" placeholder="Pieces">' +
          '<input class="input" data-k="label" value="' + esc(pk.label || '') + '" aria-label="Pack name" placeholder="Name, e.g. 50 stickers">' +
          '<input class="input" type="number" min="0" step="0.01" data-k="price" value="' + (pk.price_cents != null ? dollars(pk.price_cents) : '') + '" aria-label="Pack price" placeholder="Price $">' +
          '<button type="button" class="icon-btn" data-rm-pack="' + i + '" aria-label="Remove pack">✕</button></div>';
      }).join('') || '<p class="small muted">No packs yet.</p>';
    }
    function drawTpls() {
      $('#pr-tpls').innerHTML = templates.map(function (t, i) {
        return '<div class="tpl-row" data-i="' + i + '"><img src="' + esc(img(t.image_url)) + '" alt=""' + (t.image_url ? '' : ' style="visibility:hidden"') + '>' +
          '<input class="input" data-k="name" value="' + esc(t.name || '') + '" aria-label="Design name" placeholder="Design name">' +
          '<label class="btn white small">Image<input type="file" accept="image/*" data-tpl-file="' + i + '" hidden></label>' +
          '<button type="button" class="icon-btn" data-rm-tpl="' + i + '" aria-label="Remove design">✕</button></div>';
      }).join('') || '<p class="small muted">No designs yet.</p>';
    }
    function sync() {
      var packsMode = $('#pr-pricing').value === 'packs';
      $('#pr-unit-price').hidden = packsMode; $('#pr-packs-wrap').hidden = !packsMode; $('#pr-deal-row').hidden = packsMode;
      $('#pr-tpl-wrap').hidden = !$('[data-mode=template]').checked;
    }
    function readRows() {
      $$('#pr-packs .pack-row').forEach(function (r) {
        var pk = packs[+r.dataset.i];
        pk.qty = parseInt(r.querySelector('[data-k=qty]').value, 10) || 0;
        pk.label = r.querySelector('[data-k=label]').value.trim();
        pk.price_cents = cents(r.querySelector('[data-k=price]').value);
      });
      $$('#pr-tpls .tpl-row').forEach(function (r) { templates[+r.dataset.i].name = r.querySelector('[data-k=name]').value.trim(); });
    }
    drawPacks(); drawTpls(); sync();
    $('#pr-pricing').addEventListener('change', sync);
    $('[data-mode=template]').addEventListener('change', sync);
    $('#pr-add-pack').addEventListener('click', function () { readRows(); packs.push({ qty: '', label: '', price_cents: null }); drawPacks(); });
    $('#pr-add-tpl').addEventListener('click', function () { readRows(); templates.push({ name: '', image_url: '' }); drawTpls(); });
    $('#product-form').addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-rm-pack]'))) { readRows(); packs.splice(+b.dataset.rmPack, 1); drawPacks(); }
      if ((b = e.target.closest('[data-rm-tpl]'))) { readRows(); templates.splice(+b.dataset.rmTpl, 1); drawTpls(); }
    });
    $('#product-form').addEventListener('change', function (e) {
      var i = e.target.dataset.tplFile; if (i == null || !e.target.files[0]) return;
      readRows(); toast('Uploading design…');
      shrink(e.target.files[0]).then(api.upload).then(function (url) { templates[+i].image_url = url; drawTpls(); toast('Design image ready. Save to keep it.'); })
        .catch(function (err) { toast('Upload failed: ' + err.message); });
    });

    var imageUrl = p.image_url;
    $('#pr-file').addEventListener('change', function (e) {
      var f = e.target.files[0]; if (!f) return;
      $('#pr-up').textContent = 'Uploading…';
      shrink(f).then(api.upload).then(function (url) {
        imageUrl = url; $('#pr-img').src = img(url); $('#pr-img').hidden = false; $('#pr-up').textContent = 'Photo ready. Save to keep it.';
      }).catch(function (err) { $('#pr-up').textContent = 'Upload failed: ' + err.message; });
    });

    function parseGroups(text) {
      var used = {};
      return text.split(/\n\s*\n/).map(function (block) {
        var lines = block.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
        if (lines.length < 2) return null;
        var label = lines[0], key = slugify(label) || 'option', n = 2;
        var old = (p.option_groups || []).filter(function (g) { return g.label === label; })[0];
        if (old) key = old.key;
        while (used[key]) key = slugify(label) + '-' + n++;
        used[key] = 1;
        return { key: key, label: label, choices: lines.slice(1).map(function (l) {
          var parts = l.split('|'), m = (parts[1] || '').match(/[\d.]+/);
          return { label: parts[0].trim(), extra_cents: m ? cents(m[0]) : 0 };
        }) };
      }).filter(Boolean);
    }

    $('#product-form').addEventListener('submit', function (e) {
      e.preventDefault(); readRows();
      var err = $('#pr-err'); err.hidden = true;
      var fail = function (m) { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: 'center' }); };
      var pricing = $('#pr-pricing').value;
      var modes = $$('[data-mode]').filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.mode; });
      var cleanPacks = packs.filter(function (pk) { return pk.qty > 0; });
      var cleanTpls = templates.filter(function (t) { return t.name && t.image_url; });
      if (!$('#pr-name').value.trim()) return fail('Give the product a name.');
      if (pricing === 'packs' && !cleanPacks.length) return fail('Add at least one pack (pieces and price).');
      if (pricing === 'packs' && cleanPacks.some(function (pk) { return pk.price_cents == null || isNaN(pk.price_cents); })) return fail('Every pack needs a price.');
      if (modes.indexOf('template') >= 0 && !cleanTpls.length) return fail('Add at least one design with a name and an image, or untick "picks one of your designs".');
      var row = {
        season_id: $('#pr-season').value, name: $('#pr-name').value.trim(), subtitle: $('#pr-sub').value.trim(),
        description: $('#pr-desc').value.trim(),
        contents: $('#pr-contents').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean),
        unit: ($('#pr-unit').value.trim() || 'piece').toLowerCase(), pricing: pricing,
        price_cents: cents($('#pr-price').value), min_qty: Math.max(1, parseInt($('#pr-min').value, 10) || 1),
        packs: cleanPacks.map(function (pk) { return { qty: pk.qty, label: pk.label || (pk.qty + ' ' + VZ.plural(($('#pr-unit').value.trim() || 'piece').toLowerCase(), pk.qty)), price_cents: pk.price_cents }; }),
        option_groups: parseGroups($('#pr-groups').value),
        design_modes: modes, text_label: $('#pr-tlabel').value.trim() || 'Your text',
        text_max: Math.max(5, Math.min(300, parseInt($('#pr-tmax').value, 10) || 60)),
        templates: cleanTpls, requires_proof: $('#pr-proof').checked,
        deal: (pricing === 'per_unit' && parseInt($('#pr-deal-qty').value, 10) > 1 && $('#pr-deal-price').value !== '') ? { qty: parseInt($('#pr-deal-qty').value, 10), price_cents: cents($('#pr-deal-price').value) } : null,
        unit_note: $('#pr-unit-note').value.trim(), price_visible: $('#pr-price-vis').checked,
        badge: $('#pr-badge').value.trim(), sort: parseInt($('#pr-sort').value, 10) || 0, image_url: imageUrl || '', active: $('#pr-active').checked
      };
      if (id) row.id = id;
      api.saveProduct(row).then(function () { closeDrawer(); toast('Product saved'); return loadCatalog(); }).catch(function (e) { fail('Save failed: ' + e.message); });
    });
    if (id) $('#pr-del').addEventListener('click', function () {
      if (!confirm('Delete "' + p.name + '"? This cannot be undone. Past orders keep their details. (To just hide it, untick "Show on the website".)')) return;
      api.deleteProduct(id).then(function () { closeDrawer(); toast('Product deleted'); return loadCatalog(); }).catch(function (e) { toast('Delete failed: ' + e.message); });
    });
  }

  // resize photos in the browser before upload (phone photos are 3–5 MB)
  function shrink(file) {
    return new Promise(function (res) {
      if (!/^image\//.test(file.type)) return res(file);
      var im = new Image(), url = URL.createObjectURL(file);
      im.onload = function () {
        var max = 1400, s = Math.min(1, max / Math.max(im.width, im.height));
        var c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        c.toBlob(function (b) { URL.revokeObjectURL(url); res(b ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file); }, 'image/jpeg', .82);
      };
      im.onerror = function () { res(file); };
      im.src = url;
    });
  }

  // ─────────────────────────── settings ───────────────────────────
  var settings = null;
  function loadSettings() {
    return api.settings().then(function (s) {
      settings = s;
      $('#s-local-fee').value = dollars(s.local_delivery_fee_cents);
      $('#s-free-min').value = s.free_delivery_min_bags;
      $('#s-free-cents').value = dollars(s.free_delivery_min_cents || 0);
      $('#s-zips').value = (s.local_zip_prefixes || []).join(', ');
      $('#s-ship-on').checked = !!s.shipping_enabled;
      $('#s-ship-base').value = dollars(s.shipping_base_cents);
      $('#s-ship-bag').value = dollars(s.shipping_per_bag_cents);
      $('#s-ann').value = String(s.announcement || '').split('|').join('\n');
      shipExample();
    }).catch(function (e) { toast('Could not load settings: ' + e.message); });
  }
  function shipExample() {
    var b = cents($('#s-ship-base').value), per = cents($('#s-ship-bag').value);
    $('#ship-example').textContent = 'Example: shipping stickers/ribbons only costs ' + money(b) + '; 50 goodie bags costs ' + money(b + per * 50) + '; 100 bags costs ' + money(b + per * 100) + '.';
  }
  ['#s-ship-base', '#s-ship-bag'].forEach(function (s) { $(s).addEventListener('input', shipExample); });
  $('#settings-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var zips = $('#s-zips').value.split(/[\s,]+/).map(function (z) { return z.trim(); }).filter(function (z) { return /^\d{1,5}$/.test(z); });
    if (!zips.length) { toast('Enter at least one ZIP prefix, like 112'); return; }
    api.saveSettings({
      local_delivery_fee_cents: cents($('#s-local-fee').value), free_delivery_min_bags: parseInt($('#s-free-min').value, 10) || 0,
      free_delivery_min_cents: cents($('#s-free-cents').value),
      local_zip_prefixes: zips, shipping_enabled: $('#s-ship-on').checked,
      shipping_base_cents: cents($('#s-ship-base').value), shipping_per_bag_cents: cents($('#s-ship-bag').value),
      announcement: $('#s-ann').value.split('\n').map(function (x) { return x.trim().replace(/\|/g, '/'); }).filter(Boolean).join('|')
    }).then(function () { $('#settings-msg').textContent = 'Saved ✓'; toast('Settings saved'); setTimeout(function () { $('#settings-msg').textContent = ''; }, 3000); })
      .catch(function (e) { toast('Save failed: ' + e.message); });
  });

  // ─────────────────────────── boot ───────────────────────────
  function start(user) {
    $('#login').hidden = true; $('#a-tabs').hidden = false;
    $('#a-user').innerHTML = '<span>' + esc(user.email) + '</span><button type="button" id="signout">Sign out</button>';
    $('#signout').addEventListener('click', function () { try { localStorage.removeItem('vz_admin_ok'); } catch (e) {} if (VZ.DEMO) location.reload(); else api.signOut(); });
    var tab = (location.hash || '#orders').slice(1);
    showTab(['orders', 'catalog', 'settings'].indexOf(tab) >= 0 ? tab : 'orders');
    loadOrders();
    setInterval(function () { if (!document.hidden && !$('#tab-orders').hidden && !drawer.classList.contains('open')) loadOrders(); }, 60000);
  }
  function showLogin(msg) {
    $('#login').hidden = false;
    if (msg) { $('#login-msg').textContent = msg; $('#login-msg').style.color = 'var(--err)'; }
  }
  $('#login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var m = $('#login-msg'); m.style.color = ''; m.textContent = 'Sending…';
    api.sendLink($('#login-email').value.trim()).then(function () { m.textContent = 'Check your email for the sign-in link. You can close this tab.'; })
      .catch(function (err) { m.textContent = 'Could not send: ' + err.message; m.style.color = 'var(--err)'; });
  });

  // Simple code lock in front of the admin. This only keeps casual visitors out: the real protection
  // for orders is the Supabase email sign-in (once connected), which the database enforces.
  // To change the code: put the SHA-256 of "vendorz-admin:<new code>" here.
  var CODE_HASH = '655cd2dc8c46f37239ce2159526ab27294239dd35f631fbd2283f83312c2211a';
  var unlocked = false;
  try { unlocked = localStorage.getItem('vz_admin_ok') === CODE_HASH; } catch (e) {}
  if (!unlocked) {
    $('.a-main').innerHTML = '<form class="form-card a-login" id="code-form"><h2>Admin</h2><p class="muted">Enter the admin code.</p>' +
      '<label class="field"><span>Code</span><input id="admin-code" type="password" inputmode="numeric" autocomplete="current-password" required autofocus></label>' +
      '<button class="btn" type="submit">Open admin</button><p class="small" id="code-msg" role="alert" style="margin-top:10px"></p></form>';
    $('#code-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = 'vendorz-admin:' + $('#admin-code').value.trim();
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)).then(function (buf) {
        var h = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
        if (h === CODE_HASH) { try { localStorage.setItem('vz_admin_ok', h); } catch (er) {} location.reload(); }
        else { var m = $('#code-msg'); m.textContent = 'That code is not right.'; m.style.color = 'var(--err)'; $('#admin-code').select(); }
      });
    });
    return;
  }
  $('#demo-banner').hidden = !VZ.DEMO;
  api.session().then(function (u) {
    if (!u) return showLogin();
    if (u.notAdmin) { $('#a-user').innerHTML = '<span>' + esc(u.email) + '</span><button type="button" id="signout">Sign out</button>'; $('#signout').onclick = function () { try { localStorage.removeItem('vz_admin_ok'); } catch (e) {} api.signOut(); }; return showLogin(u.email + ' is not on the admin list. Add it in Supabase (see SETUP.md).'); }
    start(u);
  }).catch(function (e) { showLogin('Could not connect: ' + e.message); });
})();
