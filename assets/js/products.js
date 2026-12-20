// Product cards, simple "add to order" controls, and the customizer for custom-made products
// (packs, options like size/color, and a design: typed text, uploaded logo, or a template).
(function () {
  var VZ = window.VZ, esc = VZ.esc, money = VZ.money;

  function imgTag(u, alt) { return '<img src="' + esc(u) + '" alt="' + esc(alt || '') + '" loading="lazy">'; }

  VZ.productCard = function (p, season) {
    var href = 'product.html?id=' + encodeURIComponent(p.id);
    var media = '<a href="' + href + '" tabindex="-1" aria-hidden="true">' + (p.image_url ? imgTag(p.image_url, p.name) : '<div class="ph">' + esc(p.name) + '</div>') + '</a>';
    var from = VZ.fromPrice(p), buy, priceRow;
    if (p.custom) {
      priceRow = '<div class="price-row"><span class="price">' + (p.pricing === 'packs' ? '<small>from</small> ' : '') + money(from.cents) + ' <small>' + esc(from.label) + '</small></span>' +
        (p.unit_note ? '<span class="min">' + esc(p.unit_note) + '</span>' : p.requires_proof ? '<span class="min">Proof before printing</span>' : '') + '</div>';
      buy = season.orderable ? '<a class="btn block" href="' + href + '">Personalize</a>' : null;
    } else {
      priceRow = '<div class="price-row"><span class="price">' + money(p.price_cents) + ' <small>' + esc(from.label) + '</small></span><span class="min">' + (p.unit_note ? esc(p.unit_note) : 'Min ' + p.min_qty) + '</span></div>';
      if (season.orderable) {
        var inCart = VZ.cart.find(p.id);
        buy = '<div class="buy" data-buy="' + esc(p.id) + '">' +
          '<div class="qty" data-min="' + p.min_qty + '">' +
            '<button type="button" data-q="-1" aria-label="Fewer">−</button>' +
            '<input type="number" inputmode="numeric" min="' + p.min_qty + '" step="1" value="' + (inCart ? inCart.count : p.min_qty) + '" aria-label="How many ' + esc(p.name) + '">' +
            '<button type="button" data-q="1" aria-label="More">+</button></div>' +
          '<button class="btn" type="button" data-add>' + (inCart ? 'Update order' : 'Add to order') + '</button></div>' +
          '<div class="field-err" data-err hidden></div>';
      }
    }
    if (season.orderable && !VZ.ORDERING && !p.custom) buy = '<button class="btn block soon-btn" type="button" disabled>Online ordering coming soon</button>' +
      '<p class="small muted" style="text-align:center">To order now, <a href="https://wa.me/16467701541" target="_blank" rel="noopener"><b>WhatsApp</b></a> or call (646) 770-1541</p>';
    if (!buy) buy = '<a class="btn white block" href="contact.html?interest=' + encodeURIComponent(season.name) + '">' +
      (season.closed ? 'Closed for this year. Contact us' : 'Back next season. Ask to be notified') + '</a>';
    return '<article class="product c-' + esc(season.color) + ' reveal">' +
      '<div class="media">' + media + (p.badge ? '<span class="badge">' + esc(p.badge) + '</span>' : '') + '</div>' +
      '<div class="body">' +
        '<div><span class="sub">' + esc(p.subtitle || season.name) + '</span><h3><a href="' + href + '" style="text-decoration:none">' + esc(p.name) + '</a></h3></div>' +
        (p.description ? '<p class="desc">' + esc(p.description) + '</p>' : '') +
        (p.contents && p.contents.length ? '<ul class="contents">' + p.contents.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '') +
        (p.showPrice ? priceRow : '') + buy +
      '</div></article>';
  };

  // ── simple products ──
  function step(qEl, dir) {
    var inp = qEl.querySelector('input'), min = +qEl.dataset.min, cur = parseInt(inp.value, 10) || min;
    inp.value = Math.max(min, Math.min(5000, cur + dir * (cur >= 100 ? 10 : 5)));
  }
  document.addEventListener('click', function (e) {
    var q = e.target.closest('.buy [data-q]');
    if (q) { step(q.closest('.qty'), +q.dataset.q); return; }
    var add = e.target.closest('.buy [data-add]');
    if (add) {
      var wrap = add.closest('.buy'), id = wrap.dataset.buy, qEl = wrap.querySelector('.qty');
      var val = parseInt(qEl.querySelector('input').value, 10), min = +qEl.dataset.min;
      var err = wrap.parentElement.querySelector('[data-err]');
      if (!val || val < min) { err.textContent = 'Minimum order is ' + min + '.'; err.hidden = false; return; }
      err.hidden = true;
      VZ.cart.put({ key: id, product_id: id, count: val });
      add.textContent = 'Update order';
      VZ.toast(val + ' added to your order');
      return;
    }
    var c = e.target.closest('[data-customize]');
    if (c) { openCustomizer(c.dataset.customize, null); return; }
    var ed = e.target.closest('[data-edit-line]');
    if (ed) { location.href = 'product.html?key=' + encodeURIComponent(ed.dataset.editLine); }
  });

  // ── customizer ──
  var box = document.createElement('div');
  box.innerHTML = '<div class="drawer-back" id="cz-back"></div>' +
    '<aside class="drawer cz" id="cz" role="dialog" aria-modal="true" aria-labelledby="cz-title" aria-hidden="true">' +
    '<header><h2 id="cz-title"></h2><button class="icon-btn" type="button" data-cz-close aria-label="Close">✕</button></header>' +
    '<form class="items" id="cz-form" novalidate></form><footer id="cz-foot"></footer></aside>';
  document.body.appendChild(box);
  var cz = document.getElementById('cz'), czBack = document.getElementById('cz-back');
  var state = null, product = null, lastFocus = null;

  function close() { cz.classList.remove('open'); czBack.classList.remove('open'); cz.setAttribute('aria-hidden', 'true'); if (lastFocus) lastFocus.focus(); }
  czBack.addEventListener('click', close);
  cz.addEventListener('click', function (e) { if (e.target.closest('[data-cz-close]')) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && cz.classList.contains('open')) close(); });

  function openCustomizer(pid, existing) {
    VZ.getCatalog().then(function (cat) {
      product = cat.productById[pid]; if (!product) return;
      var p = product;
      state = existing ? JSON.parse(JSON.stringify(existing)) : {
        product_id: p.id, count: 1, pack: p.pricing === 'packs' ? 0 : null, choices: {},
        design: p.design_modes.length ? { mode: p.design_modes[0], text: '' } : null
      };
      if (!existing && p.pricing !== 'packs') state.count = p.min_qty;
      p.option_groups.forEach(function (g) { if (!state.choices[g.key] && g.choices[0]) state.choices[g.key] = g.choices[0].label; });
      document.getElementById('cz-title').textContent = p.name;
      cz.className = 'drawer cz c-' + p.season.color;
      render();
      lastFocus = document.activeElement;
      cz.classList.add('open'); czBack.classList.add('open'); cz.setAttribute('aria-hidden', 'false');
      document.getElementById('cz-form').scrollTop = 0;
      setTimeout(function () { cz.querySelector('[data-cz-close]').focus(); }, 50);
    });
  }
  VZ.openCustomizer = openCustomizer;

  var MODE_LABEL = { text: 'Type your text', upload: 'Upload a logo', template: 'Pick our design' };

  function render() {
    var p = product, s = state, html = '';
    // packs or quantity
    if (p.pricing === 'packs') {
      html += '<fieldset class="cz-sec"><legend>Pack size</legend><div class="cz-packs">' +
        p.packs.map(function (pk, i) {
          return '<label class="cz-pack"><input type="radio" name="pack" value="' + i + '"' + (s.pack === i ? ' checked' : '') + '>' +
            '<b>' + esc(pk.label || pk.qty + ' ' + VZ.plural(p.unit, pk.qty)) + '</b><span>' + money(pk.price_cents) + '</span>' +
            '<small>' + money(Math.round(pk.price_cents / pk.qty)) + ' / ' + esc(p.unit) + '</small></label>';
        }).join('') + '</div>' +
        '<div class="cz-count"><span>How many packs?</span><div class="qty sm"><button type="button" data-cnt="-1" aria-label="Fewer">−</button>' +
        '<input type="number" name="count" min="1" value="' + s.count + '" aria-label="Number of packs"><button type="button" data-cnt="1" aria-label="More">+</button></div></div></fieldset>';
    } else {
      html += '<fieldset class="cz-sec"><legend>How many? <span class="muted small">(min ' + p.min_qty + ')</span></legend>' +
        '<div class="qty sm"><button type="button" data-cnt="-5" aria-label="Fewer">−</button><input type="number" name="count" min="' + p.min_qty + '" value="' + s.count + '" aria-label="Quantity"><button type="button" data-cnt="5" aria-label="More">+</button></div></fieldset>';
    }
    // options
    p.option_groups.forEach(function (g) {
      html += '<fieldset class="cz-sec"><legend>' + esc(g.label) + '</legend><div class="cz-chips">' +
        g.choices.map(function (c) {
          return '<label class="cz-chip"><input type="radio" name="opt-' + esc(g.key) + '" data-group="' + esc(g.key) + '" value="' + esc(c.label) + '"' + (s.choices[g.key] === c.label ? ' checked' : '') + '>' +
            '<span>' + esc(c.label) + (c.extra_cents ? ' <small>+' + money(c.extra_cents) + '/' + esc(p.unit) + '</small>' : '') + '</span></label>';
        }).join('') + '</div></fieldset>';
    });
    // design
    if (p.design_modes.length) {
      var d = s.design;
      html += '<fieldset class="cz-sec"><legend>Your design</legend>' +
        (p.design_modes.length > 1 ? '<div class="seg cz-modes" role="group">' + p.design_modes.map(function (m) {
          return '<button type="button" data-mode="' + m + '" aria-pressed="' + (d.mode === m) + '">' + MODE_LABEL[m] + '</button>';
        }).join('') + '</div>' : '');
      var textField = function (label, required) {
        return '<div class="field"><label for="cz-text">' + esc(label) + (required ? '' : ' <span>(optional)</span>') + '</label>' +
          '<input id="cz-text" name="text" maxlength="' + p.text_max + '" value="' + esc(d.text || '') + '" placeholder="e.g. Happy Purim from the Cohen family" autocomplete="off">' +
          '<span class="small muted"><span id="cz-chars">' + (d.text || '').length + '</span> / ' + p.text_max + '</span></div>';
      };
      if (d.mode === 'text') {
        html += textField(p.text_label || 'Your text', true) + previewHTML();
      } else if (d.mode === 'upload') {
        html += '<div class="cz-upload">' +
          (d.path ? '<div class="cz-file"><b>✓ ' + esc(d.file_name || 'Logo uploaded') + '</b><button type="button" class="link small" data-clear-upload>Replace</button></div>'
                  : '<label class="btn white" for="cz-file">Choose a file</label><input id="cz-file" type="file" accept="image/png,image/jpeg,image/webp,image/heic,application/pdf" hidden>' +
                    '<span class="small muted">PNG, JPG, HEIC or PDF, up to 10 MB. Higher quality prints better.</span>') +
          '<span class="small" id="cz-up" role="status"></span></div>' +
          textField('Text to add with your logo', false);
      } else if (d.mode === 'template') {
        html += '<div class="cz-templates">' + p.templates.map(function (t) {
          return '<label class="cz-tpl"><input type="radio" name="template" value="' + esc(t.name) + '"' + (d.template === t.name ? ' checked' : '') + '>' +
            '<img src="' + esc(t.image_url) + '" alt=""><span>' + esc(t.name) + '</span></label>';
        }).join('') + '</div>' + textField('Name to print on it', false);
      }
      html += '</fieldset>';
    }
    if (p.requires_proof) html += '<p class="notice small" style="margin:0">We\'ll send you a proof by email or WhatsApp to approve before we print anything.</p>';
    document.getElementById('cz-form').innerHTML = html;
    renderFoot();
  }

  function previewHTML() {
    var d = state.design, color = (state.choices.color || '').toLowerCase();
    var ribbon = product.unit === 'yard';
    var map = { white: '#fff', gold: '#E8C25A', silver: '#C9CCD3', 'royal blue': '#2B4BD6', navy: '#1D2B5C', red: '#E8402A', pink: '#FF5FA2', purple: '#7A4BD6', black: '#1E1712' };
    var bg = map[color] || 'var(--accent,var(--sun))';
    var dark = ['royal blue', 'navy', 'red', 'purple', 'black'].indexOf(color) >= 0;
    return '<div class="cz-preview" aria-hidden="true"><span class="small muted">Rough preview. Your proof will show the real layout.</span>' +
      '<div class="' + (ribbon ? 'pv-ribbon' : 'pv-sticker' + (/rect/i.test(state.choices.size || '') ? ' rect' : '')) + '" style="background:' + bg + ';color:' + (dark ? '#fff' : 'var(--ink)') + '">' +
      '<span id="cz-pv">' + esc(d.text || 'Your text here') + '</span></div></div>';
  }

  function renderFoot() {
    var foot = document.getElementById('cz-foot'), priced = null, err = '';
    try { priced = VZ.priceLine(product, state); } catch (e) { err = e.message; }
    var summary = priced
      ? (priced.pack ? state.count + ' × ' + esc(priced.packLabel) + ' = ' + priced.units + ' ' + esc(VZ.plural(product.unit, priced.units)) : priced.units + ' ' + esc(VZ.plural(product.unit, priced.units)))
      : '';
    foot.innerHTML = '<div class="totals"><div><span class="small">' + summary + '</span><span class="grand" style="border:0;padding:0;margin:0">' + (priced ? money(priced.total) : '—') + '</span></div></div>' +
      '<div class="field-err" id="cz-err"' + (err && state._tried ? '' : ' hidden') + '>' + esc(err) + '</div>' +
      '<button class="btn pink block" type="button" id="cz-add">' + (state.key ? 'Save changes' : 'Add to order') + '</button>';
  }

  var form = document.getElementById('cz-form');
  form.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'pack') { state.pack = +t.value; renderFoot(); }
    else if (t.name === 'count') { state.count = Math.max(1, parseInt(t.value, 10) || 1); renderFoot(); }
    else if (t.dataset.group) { state.choices[t.dataset.group] = t.value; if (state.design && state.design.mode === 'text') refreshPreview(); renderFoot(); }
    else if (t.name === 'template') { state.design.template = t.value; renderFoot(); }
    else if (t.id === 'cz-file' && t.files[0]) upload(t.files[0]);
  });
  form.addEventListener('input', function (e) {
    if (e.target.name === 'text') {
      state.design.text = e.target.value;
      var c = document.getElementById('cz-chars'); if (c) c.textContent = e.target.value.length;
      var pv = document.getElementById('cz-pv'); if (pv) pv.textContent = e.target.value || 'Your text here';
      renderFoot();
    }
  });
  form.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cnt]');
    if (b) {
      var min = product.pricing === 'packs' ? 1 : product.min_qty;
      state.count = Math.max(min, (parseInt(state.count, 10) || min) + (+b.dataset.cnt));
      form.querySelector('[name=count]').value = state.count; renderFoot();
    }
    var m = e.target.closest('[data-mode]');
    if (m) { state.design = { mode: m.dataset.mode, text: state.design.text || '' }; render(); }
    if (e.target.closest('[data-clear-upload]')) { delete state.design.path; delete state.design.file_name; render(); }
  });
  function refreshPreview() {
    var pv = form.querySelector('.cz-preview'); if (!pv) return;
    var tmp = document.createElement('div'); tmp.innerHTML = previewHTML(); pv.replaceWith(tmp.firstChild);
  }
  function upload(file) {
    var st = document.getElementById('cz-up');
    st.style.color = ''; st.textContent = 'Uploading ' + file.name + '…';
    VZ.uploadArtwork(file).then(function (r) {
      state.design.path = r.path; state.design.file_name = r.file_name || file.name; render();
    }).catch(function (e) { st.textContent = e.message; st.style.color = 'var(--err)'; });
  }
  document.getElementById('cz-foot').addEventListener('click', function (e) {
    if (e.target.id !== 'cz-add') return;
    state._tried = true;
    try { VZ.priceLine(product, state); } catch (x) { renderFoot(); return; }
    var line = { key: state.key, product_id: product.id, count: state.count, pack: state.pack, choices: state.choices, design: state.design };
    var editing = !!state.key;
    VZ.cart.put(line);
    close();
    VZ.toast(editing ? 'Order updated' : product.name + ' added to your order');
  });
})();
