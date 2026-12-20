// Shared page chrome: ticker, header, footer, cart drawer, reveal animations.
(function () {
  document.documentElement.classList.add('js');
  var VZ = window.VZ, cfg = VZ.cfg, esc = VZ.esc;
  var page = document.body.getAttribute('data-page') || '';

  var ICON_BAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l1 14H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>';
  VZ.ICON_ARROW = '<svg class="arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  function link(href, label, key) {
    return '<a href="' + href + '"' + (key === page ? ' aria-current="page"' : '') + '>' + label + '</a>';
  }

  // header
  var head = document.getElementById('site-header');
  if (head) {
    head.outerHTML =
      '<div class="ticker" aria-label="Highlights"><div class="track" id="ticker"></div></div>' +
      '<header class="site-header"><div class="bar">' +
        '<a href="index.html" class="brand" aria-label="The Vendorz home"><i>V</i>The Vendorz</a>' +
        '<nav class="site-nav" id="site-nav">' +
          link('shop.html', 'Shop', 'shop') + link('index.html#seasons', 'Seasons', '') +
          link('index.html#how', 'How it works', '') + link('contact.html', 'Custom quote', 'contact') +
        '</nav>' +
        '<div class="header-actions">' +
          (VZ.ORDERING ? '' : '<!--') + '<button class="cart-btn" type="button" data-open-cart aria-label="Open your order">' + ICON_BAG +
            '<span class="label">Your order</span><span class="cart-count" id="cart-count">0</span></button>' + (VZ.ORDERING ? '' : '-->') +
          '<button class="menu-btn" aria-label="Menu" aria-expanded="false" aria-controls="site-nav"><span></span></button>' +
        '</div>' +
      '</div></header>';
  }

  // footer
  var foot = document.getElementById('site-footer');
  if (foot) {
    foot.outerHTML =
      '<footer class="site-footer"><div class="wrap">' +
        '<div class="cols">' +
          '<div><a href="index.html" class="brand"><i>V</i>The Vendorz</a>' +
            '<p>Custom stickers, ribbons and goodie bags for shuls, schools and simchas. Made in Brooklyn, delivered locally or shipped.</p></div>' +
          '<div><h4>Shop</h4><ul>' +
            '<li><a href="shop.html">All products</a></li><li><a href="index.html#seasons">Seasons</a></li>' +
            '<li><a href="contact.html">Custom quote</a></li></ul></div>' +
          '<div><h4>Contact</h4><ul>' +
            '<li><a href="tel:' + esc(cfg.PHONE_LINK) + '">' + esc(cfg.PHONE) + '</a></li>' +
            '<li><a href="https://wa.me/' + esc(String(cfg.PHONE_LINK).replace('+', '')) + '" target="_blank" rel="noopener">WhatsApp</a></li>' +
            '<li><a href="mailto:' + esc(cfg.EMAIL) + '">' + esc(cfg.EMAIL) + '</a></li>' +
            '<li><a href="https://instagram.com/' + esc(cfg.INSTAGRAM) + '" target="_blank" rel="noopener">@' + esc(cfg.INSTAGRAM) + '</a></li></ul></div>' +
        '</div>' +
        '<small>© ' + new Date().getFullYear() + ' The Vendorz. Brooklyn, NY.</small>' +
      '</div></footer>';
  }

  // cart drawer
  var drawerWrap = document.createElement('div');
  drawerWrap.innerHTML =
    '<div class="drawer-back" data-close-cart></div>' +
    '<aside class="drawer" id="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title" aria-hidden="true">' +
      '<header><h2 id="cart-title">Your order</h2><button class="icon-btn" type="button" data-close-cart aria-label="Close">✕</button></header>' +
      '<div class="items" id="cart-items"></div>' +
      '<footer id="cart-foot"></footer>' +
    '</aside>' +
    '<div class="toast" id="toast" role="status" aria-live="polite"></div>' +
    (VZ.DEMO && VZ.ORDERING ? '<div class="demo-flag" title="No database connected yet: sample products, no real payments">Preview mode</div>' : '');
  document.body.appendChild(drawerWrap);

  var drawer = document.getElementById('cart-drawer');
  var back = document.querySelector('.drawer-back');
  var lastFocus = null;
  function openCart() {
    lastFocus = document.activeElement;
    drawer.classList.add('open'); back.classList.add('open'); drawer.setAttribute('aria-hidden', 'false');
    renderDrawer();
    setTimeout(function () { drawer.querySelector('[data-close-cart]').focus(); }, 50);
  }
  function closeCart() {
    drawer.classList.remove('open'); back.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true');
    if (lastFocus) lastFocus.focus();
  }
  VZ.openCart = openCart;
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-open-cart]')) { e.preventDefault(); openCart(); }
    if (e.target.closest('[data-close-cart]')) closeCart();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drawer.classList.contains('open')) closeCart(); });

  VZ.toast = function (msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 2400);
  };

  function lineHTML(l) {
    var p = l.product, pr = l.priced, ln = l.line;
    var img = p.image_url ? '<img src="' + esc(p.image_url) + '" alt="" loading="lazy">' : '<div class="ph"></div>';
    var packs = p.pricing === 'packs';
    var meta = packs
      ? (pr ? esc(pr.packLabel) + ' · ' + VZ.money(pr.each) + ' per pack' : '')
      : VZ.money(pr ? pr.each : p.price_cents) + ' per ' + esc(p.unit) + ' · min ' + p.min_qty;
    var details = [];
    if (pr) Object.keys(pr.choices).forEach(function (k) { details.push(esc(k) + ': ' + esc(pr.choices[k])); });
    if (ln.design) details.push(esc(VZ.designText(ln.design)));
    var min = packs ? 1 : p.min_qty;
    return '<div class="line-item">' + img + '<div>' +
      '<h4>' + esc(p.name) + '</h4><div class="meta">' + meta + '</div>' +
      (details.length ? '<div class="meta">' + details.join('<br>') + '</div>' : '') +
      '<div class="row"><div class="qty sm" data-key="' + esc(l.key) + '" data-min="' + min + '" data-step="' + (packs ? 1 : 5) + '">' +
        '<button type="button" data-step="-1" aria-label="Fewer">−</button>' +
        '<input type="number" inputmode="numeric" min="' + min + '" value="' + ln.count + '" aria-label="' + (packs ? 'Packs of ' : 'Quantity of ') + esc(p.name) + '">' +
        '<button type="button" data-step="1" aria-label="More">+</button></div>' +
        '<b>' + VZ.money(l.total) + '</b></div>' +
      (l.error ? '<div class="field-err">' + esc(l.error) + '</div>' : '') +
      '<div class="row" style="justify-content:flex-start;gap:14px;margin-top:4px">' +
        (p.custom && VZ.openCustomizer ? '<button class="link small" type="button" data-edit-line="' + esc(l.key) + '">Edit</button>' : '') +
        '<button class="link small" type="button" data-remove="' + esc(l.key) + '">Remove</button></div>' +
      '</div></div>';
  }
  VZ.lineHTML = lineHTML;

  // quantity controls in the cart drawer / checkout edit the cart directly
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.qty.sm[data-key] [data-step]');
    if (b) {
      var q = b.closest('.qty'), inp = q.querySelector('input');
      var min = +q.dataset.min, cur = +inp.value || 0, base = +q.dataset.step;
      var size = base === 1 ? 1 : (cur >= 100 ? 10 : 5);
      var next = cur + (+b.dataset.step) * size;
      if (next < min) next = cur > min ? min : (confirm('Remove this from your order?') ? 0 : cur);
      VZ.cart.setCount(q.dataset.key, next);
    }
    var r = e.target.closest('[data-remove]');
    if (r) VZ.cart.remove(r.dataset.remove);
  });
  document.addEventListener('change', function (e) {
    var inp = e.target.closest('.qty.sm[data-key] input');
    if (inp) VZ.cart.setCount(inp.closest('.qty').dataset.key, inp.value);
  });

  var catalog = null;
  function renderDrawer() {
    var items = document.getElementById('cart-items'), footEl = document.getElementById('cart-foot');
    if (!catalog) { items.innerHTML = '<div class="empty">Loading…</div>'; footEl.innerHTML = ''; return; }
    var lines = VZ.cart.lines(catalog);
    if (!lines.length) {
      items.innerHTML = '<div class="empty">Nothing here yet.<br><br><a class="btn small" href="shop.html">Browse products</a></div>';
      footEl.innerHTML = ''; return;
    }
    items.innerHTML = lines.map(lineHTML).join('');
    var sub = lines.reduce(function (n, l) { return n + l.total; }, 0);
    var bags = VZ.cart.bags(lines);
    var s = catalog.settings, need = s.free_delivery_min_bags - bags;
    var bad = lines.some(function (l) { return l.error; });
    var freeNote = VZ.deliveryCents(s, 'local', bags, sub) === 0 ? 'Free local delivery in Brooklyn'
      : bags > 0 ? 'Add ' + need + ' more bags for free local delivery' : 'Local delivery ' + VZ.money(s.local_delivery_fee_cents) + ' · shipping available';
    footEl.innerHTML =
      '<div class="totals"><div><span>Subtotal</span><span>' + VZ.money(sub) + '</span></div>' +
      '<div class="small muted"><span>' + freeNote + '</span></div></div>' +
      '<a class="btn pink block" href="checkout.html"' + (bad ? ' aria-disabled="true" style="pointer-events:none;opacity:.5"' : '') + '>Checkout ' + VZ.ICON_ARROW + '</a>';
  }

  function updateCount() {
    var el = document.getElementById('cart-count');
    if (!el) return;
    var n = catalog ? VZ.cart.lines(catalog).length : 0;
    if (String(n) !== el.textContent) {
      el.textContent = n;
      var btn = el.closest('.cart-btn'); btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump');
    }
  }
  VZ.cart.onChange(function () { updateCount(); if (drawer.classList.contains('open')) renderDrawer(); });

  VZ.getCatalog().then(function (cat) {
    catalog = cat; VZ.cart.prune(cat); updateCount();
    var t = document.getElementById('ticker');
    var msgs = String(cat.settings.announcement || '').split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!VZ.ORDERING) msgs = msgs.map(function (m) { return m.replace(/now taking orders/i, 'coming soon to order online'); });
    if (t && msgs.length) {
      var set = msgs.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('');
      while (set.length < 600) set += set; // long enough to fill wide screens
      t.innerHTML = set + set.replace(/<span>/g, '<span aria-hidden="true">');
    } else if (t) t.parentElement.hidden = true;
  }).catch(function (e) { console.error(e); });

  // mobile menu
  var mbtn = document.querySelector('.menu-btn'), nav = document.getElementById('site-nav');
  if (mbtn) {
    mbtn.addEventListener('click', function () { var o = nav.classList.toggle('open'); mbtn.setAttribute('aria-expanded', o); });
    nav.addEventListener('click', function (e) { if (e.target.tagName === 'A') { nav.classList.remove('open'); mbtn.setAttribute('aria-expanded', false); } });
  }

  // reveal on scroll
  VZ.reveal = function (root) {
    var els = (root || document).querySelectorAll('.reveal:not(.in)');
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!('IntersectionObserver' in window) || reduce) { els.forEach(function (el) { el.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } });
    }, { threshold: .08, rootMargin: '0px 0px -5% 0px' });
    els.forEach(function (el) { io.observe(el); });
  };
  VZ.reveal();
})();
