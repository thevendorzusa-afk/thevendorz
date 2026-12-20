// Product page: gallery with a live preview, design picker, option tiles, quantity, and ordering.
// While online ordering is off (VZ.ORDERING false) the button opens WhatsApp with the customer's choices filled in.
(function () {
  var VZ = window.VZ, esc = VZ.esc, money = VZ.money;
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var WA = '16467701541';
  var SWATCH = { white: '#ffffff', gold: '#D9B24C', silver: '#C9CCD3', 'royal blue': '#2B4BD6', navy: '#1D2B5C', red: '#D8342A', pink: '#F45B9C', purple: '#7A4BD6', black: '#1E1712' };
  var DARK = ['royal blue', 'navy', 'red', 'purple', 'black'];
  var p = null, season = null, state = null, view = 'preview', localImg = null, svgCache = {};

  function isRibbon() { return p.unit === 'yard' || /ribbon/i.test(p.name); }
  function choiceBy(re) {
    var g = p.option_groups.filter(function (g) { return re.test(g.label); })[0];
    return g ? state.choices[g.key] || '' : '';
  }

  // ── preview ──
  function fetchSvg(url) {
    if (!svgCache[url]) svgCache[url] = fetch(url).then(function (r) { return r.ok ? r.text() : ''; }).catch(function () { return ''; });
    return svgCache[url];
  }
  function personalize(svgText, text) {
    var doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
    var svg = doc.documentElement;
    if (!svg || svg.nodeName !== 'svg') return null;
    [].slice.call(svg.querySelectorAll('script,foreignObject')).forEach(function (n) { n.remove(); });
    [].slice.call(svg.querySelectorAll('text')).forEach(function (t) {
      if (/your name here/i.test(t.textContent)) {
        var val = (text || '').trim();
        t.textContent = val || 'Your name here';
        var base = parseFloat(t.getAttribute('font-size')) || 22;
        var len = (val || 'Your name here').length;
        if (len > 14) t.setAttribute('font-size', Math.max(11, base * 14 / len).toFixed(1));
        if (!val) t.setAttribute('opacity', '.45');
      }
    });
    svg.removeAttribute('width'); svg.removeAttribute('height');
    svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Preview of your design');
    return svg;
  }

  function renderStage() {
    var stage = $('stage');
    if (view !== 'preview') {
      stage.innerHTML = '<img src="' + esc(view) + '" alt="' + esc(p.name) + '">';
      return;
    }
    var d = state.design || {};
    var text = (d.text || '').trim();
    if (isRibbon()) {
      var color = choiceBy(/color/i).toLowerCase();
      var bg = SWATCH[color] || '#F45B9C';
      var w = choiceBy(/width/i);
      var h = /1\.5/.test(w) ? 96 : /^1"/.test(w) ? 72 : 52;
      var label = d.mode === 'upload' ? (localImg ? '<img src="' + localImg + '" alt="">' : '') + (text ? '<span>' + esc(text) + '</span>' : (localImg ? '' : '<span>Your logo here</span>')) : '<span>' + esc(text || 'Your text here') + '</span>';
      stage.innerHTML = '<div class="pv-stage"><div class="pv-roll" style="--rb:' + bg + '"></div>' +
        '<div class="pv-band" style="background:' + bg + ';height:' + h + 'px;color:' + (DARK.indexOf(color) >= 0 ? '#fff' : '#1E1712') + '">' + label + label + label + '</div>' +
        '<p class="pv-cap">' + esc([w, choiceBy(/color/i)].filter(Boolean).join(' · ')) + ' ribbon. Rough preview; your proof shows the real layout.</p></div>';
      return;
    }
    var rect = /rect/i.test(choiceBy(/size|shape/i));
    var cap = '<p class="pv-cap">' + esc(choiceBy(/size|shape/i)) + ' sticker. Rough preview; your proof shows the real layout.</p>';
    if (d.mode === 'template' && d.template) {
      var t = p.templates.filter(function (x) { return x.name === d.template; })[0];
      if (t) {
        var token = state._tok = Math.random();
        stage.innerHTML = '<div class="pv-stage"><div class="pv-sticker-svg' + (rect ? ' rect' : '') + '"></div>' + cap + '</div>';
        fetchSvg(t.image_url).then(function (txt) {
          if (state._tok !== token) return;
          var svg = txt && personalize(txt, text);
          var box = stage.querySelector('.pv-sticker-svg');
          if (!box) return;
          if (svg) box.appendChild(svg); else box.innerHTML = '<img src="' + esc(t.image_url) + '" alt="">';
        });
        return;
      }
    }
    var inner = d.mode === 'upload'
      ? (localImg ? '<img src="' + localImg + '" alt="Your logo">' : '<span class="pv-ph">Your logo</span>') + (text ? '<span class="pv-t small">' + esc(text) + '</span>' : '')
      : '<span class="pv-t">' + esc(text || 'Your text here') + '</span>';
    stage.innerHTML = '<div class="pv-stage"><div class="pv-sticker2' + (rect ? ' rect' : '') + '">' + inner + '</div>' + cap + '</div>';
  }

  function renderThumbs() {
    var items = [];
    if (p.custom) items.push({ v: 'preview', html: '<span class="thumb-pv">Your<br>preview</span>' });
    if (p.image_url) items.push({ v: p.image_url, html: '<img src="' + esc(p.image_url) + '" alt="">' });
    (p.templates || []).forEach(function (t) { items.push({ v: t.image_url, html: '<img src="' + esc(t.image_url) + '" alt="">' }); });
    $('thumbs').innerHTML = items.length > 1 ? items.map(function (it) {
      return '<button type="button" role="tab" aria-selected="' + (it.v === view) + '" data-view="' + esc(it.v) + '">' + it.html + '</button>';
    }).join('') : '';
  }

  // ── panel ──
  var MODES = { template: ['Pick a design', 'Choose one of ours and add your name'], text: ['Type your text', 'Your name or message, printed in our layout'], upload: ['Upload a logo', 'Your shul or family logo'] };

  function render() {
    // design
    if (p.design_modes.length) {
      $('step-design').hidden = false;
      var order = ['template', 'text', 'upload'].filter(function (m) { return p.design_modes.indexOf(m) >= 0; });
      $('modes').innerHTML = order.map(function (m) {
        return '<label class="tile mode"><input type="radio" name="mode" value="' + m + '"' + (state.design.mode === m ? ' checked' : '') + '><b>' + MODES[m][0] + '</b><small>' + MODES[m][1] + '</small></label>';
      }).join('');
      var d = state.design, html = '';
      if (d.mode === 'template') {
        html += '<div class="tpl-grid">' + p.templates.map(function (t) {
          return '<label class="tile tpl"><input type="radio" name="template" value="' + esc(t.name) + '"' + (d.template === t.name ? ' checked' : '') + '><img src="' + esc(t.image_url) + '" alt=""><span>' + esc(t.name) + '</span></label>';
        }).join('') + '</div>';
      }
      if (d.mode === 'upload') {
        html += '<div class="up-row">' +
          (localImg || d.path ? '<span class="up-ok">✓ ' + esc(d.file_name || 'Logo added') + '</span><button type="button" class="link small" id="up-clear">Change</button>'
                              : '<label class="btn white" for="up-file">Choose a file</label>') +
          '<input id="up-file" type="file" accept="image/png,image/jpeg,image/webp,image/heic,application/pdf" hidden>' +
          '<span class="small muted" id="up-msg">' + (VZ.ORDERING ? 'PNG, JPG, HEIC or PDF, up to 10 MB.' : 'You\'ll send us the file on WhatsApp. Pick it here to see a preview.') + '</span></div>';
      }
      var label = d.mode === 'template' ? 'Name to print' : d.mode === 'upload' ? 'Text to add (optional)' : (p.text_label || 'Your text');
      html += '<div class="field"><label for="p-text">' + esc(label) + '</label>' +
        '<input id="p-text" maxlength="' + p.text_max + '" value="' + esc(d.text || '') + '" placeholder="' + (d.mode === 'template' ? 'e.g. The Cohen Family' : 'e.g. Purim Sameach from the Cohens') + '" autocomplete="off">' +
        '<span class="small muted"><span id="p-chars">' + (d.text || '').length + '</span> of ' + p.text_max + ' characters</span></div>';
      $('design-body').innerHTML = html;
    }
    // options
    if (p.option_groups.length) {
      $('step-options').hidden = false;
      $('options').innerHTML = p.option_groups.map(function (g) {
        var kind = /color/i.test(g.label) ? 'swatch' : /size|shape/i.test(g.label) ? 'shape' : /width/i.test(g.label) ? 'width' : 'plain';
        return '<fieldset class="opt"><legend>' + esc(g.label) + ': <b>' + esc(state.choices[g.key] || '') + '</b></legend><div class="opt-tiles ' + kind + '">' +
          g.choices.map(function (c) {
            var vis = '';
            if (kind === 'swatch') vis = '<i class="sw" style="background:' + (SWATCH[c.label.toLowerCase()] || '#ccc') + '"></i>';
            if (kind === 'shape') vis = '<i class="shp ' + (/rect/i.test(c.label) ? 'rect' : 'round') + (/3"/.test(c.label) && !/×/.test(c.label) ? ' big' : '') + '"></i>';
            if (kind === 'width') vis = '<i class="wd" style="height:' + (/1\.5/.test(c.label) ? 14 : /^1"/.test(c.label) ? 10 : 6) + 'px"></i>';
            return '<label class="tile opt-tile" title="' + esc(c.label) + '"><input type="radio" name="g-' + esc(g.key) + '" data-group="' + esc(g.key) + '" value="' + esc(c.label) + '"' + (state.choices[g.key] === c.label ? ' checked' : '') + '>' +
              vis + '<span>' + (kind === 'swatch' ? '<span class="sr-only">' + esc(c.label) + '</span>' : esc(c.label)) + (c.extra_cents && VZ.ORDERING ? ' <small>+' + money(c.extra_cents) + ' each</small>' : '') + '</span></label>';
          }).join('') + '</div></fieldset>';
      }).join('');
    }
    var n = 1;
    if (p.design_modes.length) $('step-design').querySelector('h2').textContent = (n++) + '. Design';
    if (p.option_groups.length) $('options-title').textContent = (n++) + '. Options';
    $('qty-title').textContent = n + '. Quantity';
    renderQty(); renderBuy(); renderStage(); renderThumbs();
  }

  function renderQty() {
    var html;
    if (p.pricing === 'packs') {
      html = '<div class="opt-tiles packs">' + p.packs.map(function (pk, i) {
        var per = VZ.ORDERING ? '<small>' + money(pk.price_cents) + ' · ' + money(Math.round(pk.price_cents / pk.qty)) + ' each</small>' : '';
        return '<label class="tile pack"><input type="radio" name="pack" value="' + i + '"' + (state.pack === i ? ' checked' : '') + '><b>' + esc(pk.label || pk.qty + ' ' + VZ.plural(p.unit, pk.qty)) + '</b>' + per + '</label>';
      }).join('') + '</div>' +
        '<div class="cnt-row"><span>How many ' + (p.unit === 'yard' ? 'rolls' : 'packs') + '?</span>' + stepper(state.count, 1) + '</div>';
    } else {
      html = '<div class="cnt-row"><span>How many? <span class="muted">(minimum ' + p.min_qty + ')</span></span>' + stepper(state.count, p.min_qty) + '</div>';
    }
    $('qty-body').innerHTML = html;
  }
  function stepper(v, min) {
    return '<div class="qty sm"><button type="button" data-cnt="-1" aria-label="Fewer">−</button><input type="number" id="p-count" min="' + min + '" value="' + v + '" aria-label="Quantity"><button type="button" data-cnt="1" aria-label="More">+</button></div>';
  }

  function summary() {
    var lines = [p.name];
    var d = state.design;
    if (d) {
      if (d.mode === 'template') lines.push('Design: ' + (d.template || '(not picked)') + (d.text ? ', name: "' + d.text + '"' : ''));
      if (d.mode === 'text') lines.push('Text: "' + (d.text || '') + '"');
      if (d.mode === 'upload') lines.push('My logo (I\'ll send the file here)' + (d.text ? ', plus text: "' + d.text + '"' : ''));
    }
    p.option_groups.forEach(function (g) { lines.push(g.label + ': ' + (state.choices[g.key] || '')); });
    if (p.pricing === 'packs') {
      var pk = p.packs[state.pack];
      lines.push('Quantity: ' + state.count + ' × ' + (pk ? pk.label || pk.qty : ''));
    } else lines.push('Quantity: ' + state.count);
    return lines;
  }

  function renderBuy() {
    var buy = $('buy');
    if (!season.orderable) {
      buy.innerHTML = '<p class="notice">' + esc(season.name) + ' is ' + (season.closed ? 'closed for this year' : 'not open yet') + '. <a href="contact.html">Contact us</a> and we\'ll let you know when it opens.</p>';
      return;
    }
    if (!VZ.ORDERING) {
      var msg = 'Hi, I\'d like to order from your website:\n' + summary().join('\n') + '\n\nMy name:\nDelivery ZIP:';
      buy.innerHTML = '<a class="btn block" target="_blank" rel="noopener" href="https://wa.me/' + WA + '?text=' + encodeURIComponent(msg) + '">Send this order on WhatsApp</a>' +
        '<p class="small muted">Online checkout isn\'t open yet. This opens WhatsApp with your choices written out; you can edit the message before you send it. Or call (646) 770-1541.</p>';
      return;
    }
    var priced = null, err = '';
    try { priced = VZ.priceLine(p, state); } catch (e) { err = e.message; }
    buy.innerHTML = '<div class="buy-total"><span>' + (priced ? priced.units + ' ' + esc(VZ.plural(p.unit, priced.units)) : '') + '</span><b>' + (priced ? money(priced.total) : '') + '</b></div>' +
      '<div class="field-err" id="buy-err"' + (err && state._tried ? '' : ' hidden') + '>' + esc(err) + '</div>' +
      '<button class="btn block" type="button" id="add">' + (state.key ? 'Save changes' : 'Add to order') + '</button>' +
      (p.requires_proof ? '<p class="small muted">We send you a proof before we print.</p>' : '');
  }

  // ── events ──
  var panel = $('panel');
  panel.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'mode') { state.design = { mode: t.value, text: state.design.text || '', template: state.design.template || (p.templates[0] && p.templates[0].name) }; view = 'preview'; render(); return; }
    if (t.name === 'template') { state.design.template = t.value; view = 'preview'; renderStage(); renderThumbs(); renderBuy(); return; }
    if (t.dataset.group) { state.choices[t.dataset.group] = t.value; t.closest('fieldset').querySelector('legend b').textContent = t.value; view = 'preview'; renderStage(); renderThumbs(); renderBuy(); return; }
    if (t.name === 'pack') { state.pack = +t.value; renderBuy(); return; }
    if (t.id === 'p-count') { state.count = Math.max(+t.min || 1, parseInt(t.value, 10) || 1); t.value = state.count; renderBuy(); return; }
    if (t.id === 'up-file' && t.files[0]) pickFile(t.files[0]);
  });
  panel.addEventListener('input', function (e) {
    if (e.target.id !== 'p-text') return;
    state.design.text = e.target.value;
    $('p-chars').textContent = e.target.value.length;
    view = 'preview'; renderStage(); renderBuy();
  });
  panel.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cnt]');
    if (b) {
      var inp = $('p-count'), min = +inp.min || 1, cur = parseInt(inp.value, 10) || min;
      var step = p.pricing === 'packs' ? 1 : (cur >= 100 ? 10 : 5);
      state.count = Math.max(min, cur + (+b.dataset.cnt) * step); inp.value = state.count; renderBuy();
    }
    if (e.target.id === 'up-clear') { localImg = null; delete state.design.path; delete state.design.file_name; render(); }
    if (e.target.id === 'add') {
      state._tried = true;
      try { VZ.priceLine(p, state); } catch (x) { renderBuy(); return; }
      var key = VZ.cart.put({ key: state.key || (p.custom ? null : p.id), product_id: p.id, count: state.count, pack: state.pack, choices: state.choices, design: state.design });
      state.key = key;
      VZ.toast(p.name + ' saved to your order');
      renderBuy();
      if (VZ.openCart) VZ.openCart();
    }
  });
  $('thumbs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-view]'); if (!b) return;
    view = b.dataset.view; renderStage(); renderThumbs();
  });

  function pickFile(file) {
    if (localImg) URL.revokeObjectURL(localImg);
    localImg = /^image\//.test(file.type) && !/heic|heif/i.test(file.type) ? URL.createObjectURL(file) : null;
    state.design.file_name = file.name;
    view = 'preview';
    if (!VZ.ORDERING) { render(); return; }
    render();
    var msg = $('up-msg'); if (msg) msg.textContent = 'Uploading…';
    VZ.uploadArtwork(file).then(function (r) {
      state.design.path = r.path; state.design.file_name = r.file_name || file.name;
      var m = $('up-msg'); if (m) m.textContent = 'Uploaded.';
      renderBuy();
    }).catch(function (e) { var m = $('up-msg'); if (m) { m.textContent = e.message; m.style.color = 'var(--err)'; } });
  }

  // ── boot ──
  VZ.getCatalog().then(function (cat) {
    var editing = params.get('key') ? VZ.cart.find(params.get('key')) : null;
    p = cat.productById[editing ? editing.product_id : params.get('id')];
    if (!p) { $('notfound').hidden = false; return; }
    season = p.season;
    document.title = p.name + ' | The Vendorz';
    $('crumbs').innerHTML = '<a href="shop.html">Shop</a> <span aria-hidden="true">/</span> <a href="shop.html?season=' + encodeURIComponent(season.slug) + '">' + esc(season.name) + '</a> <span aria-hidden="true">/</span> <span>' + esc(p.name) + '</span>';
    $('p-season').textContent = season.name;
    $('p-name').textContent = p.name;
    var from = VZ.fromPrice(p);
    $('p-price').textContent = VZ.ORDERING && from.cents ? (p.pricing === 'packs' ? 'From ' : '') + money(from.cents) + ' ' + from.label : '';
    $('p-desc').textContent = p.description || p.subtitle || '';
    $('p-contents').innerHTML = (p.contents || []).map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('');
    $('p-proof').textContent = p.requires_proof ? 'We send you a proof by email or WhatsApp, and print only after you approve it.' : '';

    state = editing ? JSON.parse(JSON.stringify(editing)) : {
      product_id: p.id, count: p.pricing === 'packs' ? 1 : p.min_qty, pack: p.pricing === 'packs' ? Math.min(1, p.packs.length - 1) : null, choices: {},
      design: p.design_modes.length ? { mode: p.design_modes.indexOf('template') >= 0 && p.templates.length ? 'template' : p.design_modes[0], text: '' } : null
    };
    if (state.design && state.design.mode === 'template' && !state.design.template && p.templates[0]) state.design.template = p.templates[0].name;
    var want = params.get('design'), mode = params.get('mode');
    if (!editing && mode && p.design_modes.indexOf(mode) >= 0) state.design.mode = mode;
    if (!editing && want && p.templates.some(function (t) { return t.name === want; })) { state.design.mode = 'template'; state.design.template = want; }
    p.option_groups.forEach(function (g) { if (!state.choices[g.key] && g.choices[0]) state.choices[g.key] = g.choices[0].label; });
    view = p.custom ? 'preview' : (p.image_url || 'preview');
    if (!p.custom) $('step-qty').querySelector('h2').textContent = 'Quantity';
    $('pdp').hidden = false;
    render();

    var others = season.products.filter(function (x) { return x !== p; });
    if (others.length) {
      $('more').hidden = false;
      $('more-products').innerHTML = others.map(function (x) { return VZ.productCard(x, season); }).join('');
    }
  });
})();
