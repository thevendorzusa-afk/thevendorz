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
  function personalize(svgText, text, st) {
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
        var size = len > 14 ? Math.max(11, base * 14 / len) : base;
        t.setAttribute('font-size', (size * (st ? st.s : 1)).toFixed(1));
        if (st && st.font) {
          loadFont(st.font);
          t.setAttribute('font-family', "'" + st.font + "', sans-serif");
          if (FONT_INFO[st.font] && !FONT_INFO[st.font].b) t.setAttribute('font-weight', '400');
        }
        if (st && st.color) t.setAttribute('fill', st.color);
        if (!val) t.setAttribute('opacity', '.45');
      }
    });
    if (p.unit === 'sheet' && VZ.sheet && state.design) VZ.sheet.applyBgToSvg(svg, VZ.sheet.bgOf(state.design));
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
      var f = fit();
      var label = d.mode === 'upload' ? (localImg ? '<img src="' + localImg + '" alt="" style="transform:scale(' + f.s + ') rotate(' + f.r + 'deg)">' : '') + (text ? '<span dir="auto" style="' + inlineStyle(1) + '">' + esc(text) + '</span>' : (localImg ? '' : '<span>Your logo here</span>')) : '<span dir="auto" style="' + inlineStyle(1) + '">' + esc(text || 'Your text here') + '</span>';
      stage.innerHTML = '<div class="pv-stage"><div class="pv-roll" style="--rb:' + bg + '"></div>' +
        '<div class="pv-band" style="background:' + bg + ';height:' + h + 'px;color:' + (DARK.indexOf(color) >= 0 ? '#fff' : '#1E1712') + '">' + label + label + label + '</div>' +
        '<p class="pv-cap">' + esc([w, choiceBy(/color/i)].filter(Boolean).join(' · ')) + ' ribbon. Rough preview; your proof shows the real layout.</p></div>';
      return;
    }
    var rect = /rect/i.test(choiceBy(/size|shape/i));
    var sizeLabel = choiceBy(/size|shape/i) || ((p.subtitle || '').match(/[\d.]+"[^,]*/) || [''])[0];
    var cap = '<p class="pv-cap">' + esc(sizeLabel ? sizeLabel + ' sticker. ' : '') + 'Rough preview; your proof shows the real layout.</p>';
    if (d.mode === 'template' && d.template) {
      var t = p.templates.filter(function (x) { return x.name === d.template; })[0];
      if (t) {
        var token = state._tok = Math.random();
        stage.innerHTML = '<div class="pv-stage"><div class="pv-sticker-svg' + (rect ? ' rect' : '') + '"></div>' + cap + '</div>';
        fetchSvg(t.image_url).then(function (txt) {
          if (state._tok !== token) return;
          var svg = txt && personalize(txt, text, tfit());
          var box = stage.querySelector('.pv-sticker-svg');
          if (!box) return;
          if (svg) box.appendChild(svg); else box.innerHTML = '<img src="' + esc(t.image_url) + '" alt="">';
        });
        return;
      }
    }
    if (d.mode === 'upload' && localImg) {
      stage.innerHTML = '<div class="pv-stage"><div class="pv-sticker2 has-logo' + (rect ? ' rect' : '') + '"' + bgStyle() + '>' +
        '<div class="logo-frame" id="logo-frame" tabindex="0" role="application" aria-label="Your logo. Drag to move. Arrow keys move it, plus and minus resize it.">' +
        '<img id="logo-img" src="' + localImg + '" alt="Your logo" draggable="false"></div>' +
        '<span class="pv-t logo-text" id="logo-text" dir="auto" tabindex="0" role="application" aria-label="Your text. Drag to move. Arrow keys move it, plus and minus resize it."' + (text ? '' : ' hidden') + '>' + esc(text) + '</span>' + '</div>' +
        '<p class="pv-cap">Drag the logo or the text to move it. Use the sliders, mouse wheel or two fingers to resize. Keep anything important inside the dashed line; the edge can get trimmed.</p></div>';
      applyFit();
      return;
    }
    var inner = d.mode === 'upload'
      ? '<span class="pv-ph">' + (d.file_name ? 'Preview not available for this file type. We\'ll place it for you on the proof.' : 'Your logo') + '</span>' + (text ? '<span class="pv-t small">' + esc(text) + '</span>' : '')
      : '<span class="pv-t" dir="auto" style="' + inlineStyle(1) + ';font-size:calc(clamp(1.1rem,3vw,1.8rem) * ' + tfit().s + ')">' + esc(text || 'Your text here') + '</span>';
    stage.innerHTML = '<div class="pv-stage"><div class="pv-sticker2' + (rect ? ' rect' : '') + '"' + bgStyle() + '>' + inner + '</div>' + cap + '</div>';
  }

  // ── sticker background (solid or gradient) ──
  function bgOn() { return p.unit === 'sheet' && VZ.sheet && state.design; }
  function bgState() {
    var b = state.design.bg || (state.design.bg = { type: 'none', c1: '#FFFFFF', c2: '#FFC931', angle: 135 });
    return b;
  }
  function bgStyle() {
    if (!bgOn()) return '';
    var css = VZ.sheet.bgCss(VZ.sheet.bgOf(state.design));
    return css ? ' style="background:' + css + '"' : '';
  }
  var GRAD_PRESETS = [['#FF66C4', '#FFDE59'], ['#5E17EB', '#38B6FF'], ['#00BF63', '#C1FF72'], ['#FF3131', '#FF914D'], ['#004AAD', '#5CE1E6'], ['#1E1712', '#B8860B'], ['#CB6CE6', '#8C52FF'], ['#FFFFFF', '#FFC931']];
  var DIRS = [[0, '↑', 'Up'], [90, '→', 'Right'], [180, '↓', 'Down'], [270, '←', 'Left'], [135, '↘', 'Diagonal down'], [45, '↗', 'Diagonal up']];
  function bgBlock() {
    if (!bgOn()) return '';
    var b = bgState(), tpl = state.design.mode === 'template';
    var html = '<div class="tstyle bgstyle"><div class="adj-sep first"><b>Background</b></div>' +
      '<div class="bg-types" role="radiogroup" aria-label="Background">' +
      [['none', tpl ? 'Design\'s colors' : 'White'], ['solid', 'Solid color'], ['gradient', 'Gradient']].map(function (t) {
        return '<label class="tile bgt"><input type="radio" name="bgtype" value="' + t[0] + '"' + (b.type === t[0] ? ' checked' : '') + '><span>' + t[1] + '</span></label>';
      }).join('') + '</div>';
    if (b.type === 'solid') {
      html += '<div class="swatches">' + PALETTE.map(function (c) {
        return '<button type="button" class="swatch" data-bghex="' + c + '" aria-pressed="' + (c.toLowerCase() === b.c1.toLowerCase()) + '" aria-label="Background ' + c + '" style="background:' + c + '"></button>';
      }).join('') + '<label class="swatch custom" title="Any color"><input type="color" id="bg-c1" value="' + b.c1.toLowerCase() + '" aria-label="Pick any background color"><span aria-hidden="true">+</span></label></div>';
    }
    if (b.type === 'gradient') {
      html += '<div class="grad-presets">' + GRAD_PRESETS.map(function (g) {
        return '<button type="button" class="grad-chip" data-bgpreset="' + g[0] + ',' + g[1] + '" aria-label="Gradient ' + g[0] + ' to ' + g[1] + '" style="background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')"></button>';
      }).join('') + '</div>' +
        '<div class="grad-row"><label>From <input type="color" id="bg-c1" value="' + b.c1.toLowerCase() + '"></label>' +
        '<span class="grad-bar" id="grad-bar" style="background:linear-gradient(90deg,' + b.c1 + ',' + b.c2 + ')"></span>' +
        '<label>To <input type="color" id="bg-c2" value="' + b.c2.toLowerCase() + '"></label>' +
        '<button type="button" class="btn white small" data-bgswap title="Swap colors">⇄</button></div>' +
        '<div class="grad-row"><span class="small" style="font-weight:600">Direction</span>' + DIRS.map(function (dd) {
          return '<button type="button" class="dir" data-bgdir="' + dd[0] + '" aria-label="' + dd[2] + '" aria-pressed="' + (b.angle === dd[0]) + '">' + dd[1] + '</button>';
        }).join('') + '</div>' +
        '<label class="adj-row"><span>Angle</span><input type="range" id="bg-angle" min="0" max="360" step="5" value="' + b.angle + '"><output id="bg-angle-out">' + b.angle + '°</output></label>';
    }
    return html + '</div>';
  }
  function bgRefresh(full) {
    if (full) { render(); return; }
    var b = bgState();
    var bar = $('grad-bar'); if (bar) bar.style.background = 'linear-gradient(90deg,' + b.c1 + ',' + b.c2 + ')';
    var ao = $('bg-angle-out'); if (ao) ao.textContent = b.angle + '°';
    [].slice.call(document.querySelectorAll('[data-bghex]')).forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.bghex.toLowerCase() === b.c1.toLowerCase()); });
    [].slice.call(document.querySelectorAll('[data-bgdir]')).forEach(function (x) { x.setAttribute('aria-pressed', +x.dataset.bgdir === b.angle); });
    view = 'preview'; renderStage(); renderThumbs();
    clearTimeout(bgRefresh._t); bgRefresh._t = setTimeout(renderBuy, 200);
  }
  function bgText() {
    if (!bgOn()) return '';
    var b = VZ.sheet.bgOf(state.design);
    if (b.type === 'solid') return 'solid ' + b.c1.toUpperCase();
    if (b.type === 'gradient') return 'gradient ' + b.c1.toUpperCase() + ' to ' + b.c2.toUpperCase() + ', ' + b.angle + '°';
    return '';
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

  // ── logo fit (size, position, rotation) ──
  function fit() {
    if (!state.design) return { s: 1, x: 0, y: 0, r: 0 };
    if (!state.design.fit) state.design.fit = { s: 1, x: 0, y: 0, r: 0 };
    return state.design.fit;
  }
  var OLD = { dark: '#1E1712', white: '#ffffff', red: '#D8342A', gold: '#B8860B' };
  function tfit() {
    if (!state.design) return { s: 1, x: 0, y: 30, color: '#1E1712', font: '' };
    var t = state.design.tfit || (state.design.tfit = { s: 1, x: 0, y: 30, color: '#1E1712', font: '' });
    if (OLD[t.color]) t.color = OLD[t.color];
    if (!/^#[0-9a-f]{6}$/i.test(t.color || '')) t.color = '#1E1712';
    if (typeof t.font !== 'string') t.font = '';
    return t;
  }
  // colors like Canva's default palette; the color picker allows any other color
  var PALETTE = ['#000000','#545454','#737373','#a6a6a6','#d9d9d9','#ffffff',
    '#ff3131','#ff5757','#ff66c4','#cb6ce6','#8c52ff','#5e17eb',
    '#0097b2','#0cc0df','#5ce1e6','#38b6ff','#5170ff','#004aad',
    '#00bf63','#7ed957','#c1ff72','#ffde59','#ffbd59','#ff914d',
    '#1E1712','#E8402A','#FFC931','#B8860B','#C9CCD3','#1D2B5C'];
  var FONT_INFO = {};
  (window.VZ_FONTS || []).forEach(function (f) { FONT_INFO[f[0]] = { c: f[1], h: f[2], b: f[3] }; });
  var loadedFonts = {};
  function loadFont(fam, previewText) {
    if (!fam || !FONT_INFO[fam]) return;
    var key = previewText ? fam + '|p' : fam;
    if (loadedFonts[key] || (previewText && loadedFonts[fam])) return;
    loadedFonts[key] = 1;
    var l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(fam).replace(/%20/g, '+') +
      (FONT_INFO[fam].b && !previewText ? ':wght@400;700' : '') + '&display=swap' + (previewText ? '&text=' + encodeURIComponent(previewText) : '');
    if (!previewText) l.onload = function () { if (document.fonts) document.fonts.ready.then(function () { if (tfit().font === fam) refreshText(); }); };
    document.head.appendChild(l);
  }
  function halo(hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;
    var light = (r * 299 + g * 587 + b * 114) / 1000 > 150;
    return light ? '0 0 3px rgba(0,0,0,.75),0 0 1px #000' : '0 0 4px #fff,0 0 2px #fff';
  }
  function inlineStyle(withHalo) {
    var t = tfit();
    if (t.font) loadFont(t.font);
    return (t.font ? "font-family:'" + t.font.replace(/'/g, '') + "',sans-serif;" : '') + 'color:' + t.color + (withHalo ? ';text-shadow:' + halo(t.color) : '');
  }
  function refreshText() {
    var lt = $('logo-text');
    if (state.design && state.design.mode === 'upload' && lt) applyFit(); else renderStage();
    var fb = $('font-btn'); if (fb) { fb.style.fontFamily = tfit().font ? "'" + tfit().font + "',sans-serif" : ''; }
    hebrewWarn();
    clearTimeout(refreshText._t); refreshText._t = setTimeout(renderBuy, 200);
  }
  function hebrewWarn() {
    var w = $('heb-warn'); if (!w) return;
    var t = tfit(), heb = /[\u0590-\u05FF]/.test((state.design && state.design.text) || '');
    w.hidden = !(heb && t.font && FONT_INFO[t.font] && !FONT_INFO[t.font].h);
  }
  function styleText() {
    var t = tfit(); if (!(state.design && (state.design.text || '').trim())) return '';
    var bits = [];
    if (t.font) bits.push('font ' + t.font);
    if (t.color.toUpperCase() !== '#1E1712') bits.push('color ' + t.color.toUpperCase());
    if (Math.round(t.s * 100) !== 100) bits.push('size ' + Math.round(t.s * 100) + '%');
    return bits.join(', ');
  }
  function tfitText() {
    var t = state.design && state.design.tfit; if (!t || !(state.design.text || '').trim()) return '';
    var bits = [];
    bits.push(Math.abs(Math.round(t.y)) < 8 ? 'across the middle' : (t.y > 0 ? 'lower part' : 'upper part'));
    if (Math.round(t.x)) bits.push((t.x > 0 ? 'right ' : 'left ') + Math.abs(Math.round(t.x)) + '%');
    return bits.join(', ');
  }
  function fitText() {
    var f = state.design && state.design.fit; if (!f) return '';
    var bits = [];
    if (Math.round(f.s * 100) !== 100) bits.push('size ' + Math.round(f.s * 100) + '%');
    if (f.r) bits.push('rotated ' + f.r + '°');
    if (Math.round(f.x) || Math.round(f.y)) bits.push('moved ' + (f.x > 0 ? 'right ' : 'left ') + Math.abs(Math.round(f.x)) + '%, ' + (f.y > 0 ? 'down ' : 'up ') + Math.abs(Math.round(f.y)) + '%');
    return bits.join(', ');
  }
  function clampFit() {
    var f = fit();
    f.s = Math.min(4, Math.max(0.2, f.s));
    f.x = Math.min(60, Math.max(-60, f.x)); f.y = Math.min(60, Math.max(-60, f.y));
    f.r = Math.round(((f.r + 540) % 360) - 180);
    if (f.r === -180) f.r = 180;
  }
  function applyFit() {
    clampFit();
    var t = tfit();
    t.s = Math.min(3, Math.max(0.4, t.s)); t.x = Math.min(45, Math.max(-45, t.x)); t.y = Math.min(45, Math.max(-45, t.y));
    var lt = $('logo-text');
    if (lt) {
      lt.style.left = 'calc(50% + ' + t.x + '%)'; lt.style.top = 'calc(50% + ' + t.y + '%)';
      var fb = frameBox();
      lt.style.fontSize = ((fb ? fb.width : 300) * 0.075 * t.s).toFixed(1) + 'px';
      lt.style.transform = 'translate(-50%,-50%)';
      lt.style.color = t.color; lt.style.textShadow = halo(t.color);
      lt.style.fontFamily = t.font ? "'" + t.font + "',sans-serif" : '';
      if (t.font) loadFont(t.font);
    }
    var ts = $('tfit-s');
    if (ts && document.activeElement !== ts) ts.value = Math.round(t.s * 100);
    if ($('tfit-s-out')) $('tfit-s-out').textContent = Math.round(t.s * 100) + '%';
    [].slice.call(document.querySelectorAll('[data-hex]')).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.hex.toLowerCase() === t.color.toLowerCase()); });
    var hx = $('tcolor-hex'); if (hx && document.activeElement !== hx) hx.value = t.color.toUpperCase();
    var pk = $('tcolor-pick'); if (pk && document.activeElement !== pk) pk.value = t.color.toLowerCase();
    var f = fit(), img = $('logo-img');
    if (img) { img.style.left = 'calc(50% + ' + f.x + '%)'; img.style.top = 'calc(50% + ' + f.y + '%)'; img.style.transform = 'translate(-50%,-50%) scale(' + f.s + ') rotate(' + f.r + 'deg)'; }
    if (isRibbon()) [].slice.call(document.querySelectorAll('.pv-band img')).forEach(function (im) { im.style.transform = 'scale(' + f.s + ') rotate(' + f.r + 'deg)'; });
    var so = $('fit-s'), ro = $('fit-r');
    if (so && document.activeElement !== so) so.value = Math.round(f.s * 100);
    if (ro && document.activeElement !== ro) ro.value = f.r;
    if ($('fit-s-out')) $('fit-s-out').textContent = Math.round(f.s * 100) + '%';
    if ($('fit-r-out')) $('fit-r-out').textContent = f.r + '°';
    clearTimeout(applyFit._t); applyFit._t = setTimeout(renderBuy, 200);
  }

  // drag, pinch and wheel on the preview
  var pointers = {}, dragStart = null, pinchStart = null, layer = 'logo';
  function frameBox() { var fr = $('logo-frame'); return fr && fr.getBoundingClientRect(); }
  $('stage').addEventListener('pointerdown', function (e) {
    var onText = e.target.closest('#logo-text'), onFrame = e.target.closest('#logo-frame');
    if (!onText && !onFrame) return;
    e.preventDefault();
    if (!Object.keys(pointers).length) layer = onText ? 'text' : 'logo';
    (onText || onFrame).setPointerCapture(e.pointerId);
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pointers), f = layer === 'text' ? tfit() : fit();
    if (ids.length === 1) dragStart = { x: e.clientX, y: e.clientY, fx: f.x, fy: f.y };
    if (ids.length === 2) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      pinchStart = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: f.s }; dragStart = null;
    }
  });
  $('stage').addEventListener('pointermove', function (e) {
    if (!pointers[e.pointerId]) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pointers), f = layer === 'text' ? tfit() : fit(), box = frameBox(); if (!box) return;
    if (ids.length >= 2 && pinchStart) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      f.s = pinchStart.s * (Math.hypot(a.x - b.x, a.y - b.y) / pinchStart.d);
    } else if (dragStart) {
      f.x = dragStart.fx + (e.clientX - dragStart.x) / box.width * 100;
      f.y = dragStart.fy + (e.clientY - dragStart.y) / box.height * 100;
    }
    applyFit();
  });
  function endPointer(e) { delete pointers[e.pointerId]; if (Object.keys(pointers).length < 2) pinchStart = null; if (!Object.keys(pointers).length) dragStart = null; }
  $('stage').addEventListener('pointerup', endPointer);
  $('stage').addEventListener('pointercancel', endPointer);
  $('stage').addEventListener('wheel', function (e) {
    var onText = e.target.closest('#logo-text');
    if (!onText && !e.target.closest('#logo-frame')) return;
    e.preventDefault();
    var f = onText ? tfit() : fit(); f.s *= Math.exp(-e.deltaY * 0.0015); applyFit();
  }, { passive: false });
  $('stage').addEventListener('keydown', function (e) {
    var onText = e.target.closest('#logo-text');
    if (!onText && !e.target.closest('#logo-frame')) return;
    var f = onText ? tfit() : fit(), step = e.shiftKey ? 5 : 1, used = true;
    if (e.key === 'ArrowLeft') f.x -= step; else if (e.key === 'ArrowRight') f.x += step;
    else if (e.key === 'ArrowUp') f.y -= step; else if (e.key === 'ArrowDown') f.y += step;
    else if (e.key === '+' || e.key === '=') f.s *= 1.05; else if (e.key === '-' || e.key === '_') f.s /= 1.05;
    else used = false;
    if (used) { e.preventDefault(); applyFit(); }
  });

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
        var adjust = '';
        if (localImg) {
          var f = fit();
          adjust = '<div class="adjust" id="adjust">' +
            '<div class="adj-sep first"><b>Your logo</b> <span class="small muted">Drag it on the sticker to move it.</span></div>' +
            '<label class="adj-row"><span>Size</span><input type="range" id="fit-s" min="20" max="400" step="1" value="' + Math.round(f.s * 100) + '"><output id="fit-s-out">' + Math.round(f.s * 100) + '%</output></label>' +
            '<label class="adj-row"><span>Rotate</span><input type="range" id="fit-r" min="-180" max="180" step="1" value="' + f.r + '"><output id="fit-r-out">' + f.r + '°</output></label>' +
            '<div class="adj-btns">' +
              '<button type="button" class="btn white small" data-fit="rl" aria-label="Rotate left 90 degrees">↺ 90°</button>' +
              '<button type="button" class="btn white small" data-fit="rr" aria-label="Rotate right 90 degrees">↻ 90°</button>' +
              (isRibbon() ? '' : '<button type="button" class="btn white small" data-fit="center">Center</button>') +
              '<button type="button" class="btn white small" data-fit="reset">Reset</button>' +
            '</div>' +
            (isRibbon() ? '' :
            '<div class="adj-sep"><b>Text position</b> <span class="small muted">Drag the text on the sticker, or:</span></div>' +
            '<div class="adj-btns"><button type="button" class="btn white small" data-tpos="top">Top</button><button type="button" class="btn white small" data-tpos="middle">Middle</button><button type="button" class="btn white small" data-tpos="bottom">Bottom</button></div>') +
            '</div>';
        }
      }
      var label = d.mode === 'template' ? 'Name to print' : d.mode === 'upload' ? 'Text to add (optional)' : (p.text_label || 'Your text');
      html += '<div class="field"><label for="p-text">' + esc(label) + '</label>' +
        '<input id="p-text" maxlength="' + p.text_max + '" value="' + esc(d.text || '') + '" placeholder="' + (d.mode === 'template' ? 'e.g. The Cohen Family' : 'e.g. Purim Sameach from the Cohens') + '" autocomplete="off">' +
        '<span class="small muted"><span id="p-chars">' + (d.text || '').length + '</span> of ' + p.text_max + ' characters</span></div>';
      var t = tfit();
      html += '<div class="tstyle">' +
        '<div class="adj-row wide"><span>Font</span><button type="button" class="font-btn" id="font-btn" aria-haspopup="listbox" aria-expanded="false" style="' + (t.font ? "font-family:'" + esc(t.font) + "',sans-serif" : '') + '">' + esc(t.font || 'Standard font') + '<span aria-hidden="true">▾</span></button></div>' +
        '<div class="font-pop" id="font-pop" hidden>' +
          '<input class="input" id="font-q" type="search" placeholder="Search ' + (window.VZ_FONTS || []).length + ' free fonts" autocomplete="off" aria-label="Search fonts">' +
          '<div class="font-filters" role="group" aria-label="Font type">' +
            [['popular', 'Popular'], ['hebrew', 'Hebrew'], ['h', 'Script'], ['r', 'Serif'], ['s', 'Sans'], ['d', 'Display'], ['all', 'All']].map(function (x, i) {
              return '<button type="button" data-ff="' + x[0] + '" aria-pressed="' + (i === 0) + '">' + x[1] + '</button>';
            }).join('') + '</div>' +
          '<div class="font-list" id="font-list" role="listbox" aria-label="Fonts"></div>' +
        '</div>' +
        '<p class="small" id="heb-warn" hidden style="color:var(--err)">This font has no Hebrew letters. Pick one from the Hebrew list.</p>' +
        '<label class="adj-row"><span>Size</span><input type="range" id="tfit-s" min="40" max="300" step="1" value="' + Math.round(t.s * 100) + '"><output id="tfit-s-out">' + Math.round(t.s * 100) + '%</output></label>' +
        '<div class="adj-row wide"><span>Color</span><div class="swatches">' + PALETTE.map(function (c) {
          return '<button type="button" class="swatch" data-hex="' + c + '" aria-pressed="' + (c.toLowerCase() === t.color.toLowerCase()) + '" aria-label="Color ' + c + '" style="background:' + c + '"></button>';
        }).join('') +
        '<label class="swatch custom" title="Any color"><input type="color" id="tcolor-pick" value="' + t.color.toLowerCase() + '" aria-label="Pick any color"><span aria-hidden="true">+</span></label>' +
        '<input class="input hex" id="tcolor-hex" value="' + t.color.toUpperCase() + '" maxlength="7" aria-label="Color code" spellcheck="false">' +
        '</div></div>' +
      '</div>';
      html += bgBlock();
      if (d.mode === 'upload' && typeof adjust === 'string') html += adjust;
      $('design-body').innerHTML = html;
      hebrewWarn();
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
      html = '<div class="cnt-row"><span>How many ' + esc(VZ.plural(p.unit, 2)) + '?' + (p.min_qty > 1 ? ' <span class="muted">(minimum ' + p.min_qty + ')</span>' : '') + '</span>' + stepper(state.count, p.min_qty) + '</div>' +
        (p.showPrice ? '<p class="qty-total" id="qty-total"></p>' : '');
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
      var stt = styleText(); if (stt && d.mode !== 'upload') lines.push('Text style: ' + stt);
      if (d.mode === 'upload') {
        lines.push('My logo (I\'ll send the file here)' + (d.text ? ', plus text: "' + d.text + '"' : ''));
        var ft = fitText(); if (ft) lines.push('Logo placement: ' + ft);
        var stu = styleText(); if (stu) lines.push('Text style: ' + stu);
        var tt = tfitText(); if (tt) lines.push('Text placement: ' + tt);
      }
    }
    var bgt = bgText(); if (bgt) lines.push('Background: ' + bgt);
    p.option_groups.forEach(function (g) { lines.push(g.label + ': ' + (state.choices[g.key] || '')); });
    if (p.pricing === 'packs') {
      var pk = p.packs[state.pack];
      lines.push('Quantity: ' + state.count + ' × ' + (pk ? pk.label || pk.qty : ''));
    } else lines.push('Quantity: ' + state.count + ' ' + VZ.plural(p.unit, state.count) + (p.unit_note ? ' (' + p.unit_note + ')' : ''));
    if (p.showPrice) { try { lines.push('Price: ' + money(VZ.priceLine(p, state).total)); } catch (e) {} }
    return lines;
  }

  function tipHTML(pr) {
    var d = p.deal; if (!d || d.qty < 2) return '';
    var r = state.count % d.qty; if (!r) return '';
    var need = d.qty - r, extra = d.price_cents - r * pr.each;
    if (extra > pr.each || extra < 0) return '';
    return '<br><span class="small">Add ' + need + ' more ' + esc(VZ.plural(p.unit, need)) + ' for just ' + money(extra) + ' more (' + d.qty + ' for ' + money(d.price_cents) + ').</span>';
  }
  function qtyTotal() {
    var el = $('qty-total'); if (!el) return;
    try {
      var pr = VZ.priceLine(p, state);
      el.innerHTML = '<b>' + money(pr.total) + '</b> for ' + pr.units + ' ' + esc(VZ.plural(p.unit, pr.units)) +
        (pr.saved > 0 ? ' <span class="save">You save ' + money(pr.saved) + '</span>' : '') +
        tipHTML(pr);
    } catch (e) { el.textContent = ''; }
  }
  function renderBuy() {
    qtyTotal();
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

  // ── font picker ──
  var ffilter = 'popular', fshown = 60;
  function fontMatches() {
    var q = ($('font-q') ? $('font-q').value : '').trim().toLowerCase();
    var all = window.VZ_FONTS || [], list;
    if (!q && ffilter === 'popular') list = (window.VZ_FONTS_POPULAR || []).map(function (n) { return [n]; });
    else if (!q && ffilter === 'hebrew') list = (window.VZ_FONTS_HEBREW || []).map(function (n) { return [n]; }).concat(all.filter(function (f) { return f[2] && (window.VZ_FONTS_HEBREW || []).indexOf(f[0]) < 0; }));
    else list = all.filter(function (f) {
      if (q && f[0].toLowerCase().indexOf(q) < 0) return false;
      if (ffilter === 'hebrew') return f[2];
      if (/^[hrsd]$/.test(ffilter)) return f[1] === ffilter;
      return true;
    });
    return list;
  }
  var previewObs = 'IntersectionObserver' in window ? new IntersectionObserver(function (en) {
    en.forEach(function (x) { if (x.isIntersecting) { loadFont(x.target.dataset.font, x.target.dataset.font); previewObs.unobserve(x.target); } });
  }, { root: null, rootMargin: '100px' }) : null;
  function renderFontList() {
    var box = $('font-list'); if (!box) return;
    var list = fontMatches(), cur = tfit().font;
    var items = (ffilter === 'popular' || ffilter === 'hebrew') && !($('font-q').value.trim()) ? [['']].concat(list) : list;
    box.innerHTML = items.slice(0, fshown).map(function (f) {
      var n = f[0];
      return '<button type="button" role="option" aria-selected="' + (n === cur) + '" data-font="' + esc(n) + '"' + (n ? ' style="font-family:\'' + esc(n) + '\',sans-serif"' : '') + '>' + esc(n || 'Standard font') +
        (n && FONT_INFO[n] && FONT_INFO[n].h ? ' <small>עברית</small>' : '') + '</button>';
    }).join('') + (items.length > fshown ? '<button type="button" class="more" data-more>Show more (' + (items.length - fshown) + ' left)</button>' : '') +
      (!items.length ? '<p class="small muted" style="padding:10px">No fonts match.</p>' : '');
    [].slice.call(box.querySelectorAll('[data-font]')).forEach(function (b) {
      if (!b.dataset.font) return;
      if (previewObs) previewObs.observe(b); else loadFont(b.dataset.font, b.dataset.font);
    });
  }
  function toggleFontPop(open) {
    var pop = $('font-pop'), btn = $('font-btn'); if (!pop) return;
    open = open == null ? pop.hidden : open;
    pop.hidden = !open; btn.setAttribute('aria-expanded', open);
    if (open) { fshown = 60; $('font-q').value = ''; renderFontList(); $('font-q').focus(); }
  }
  document.addEventListener('click', function (e) {
    var pop = $('font-pop');
    if (pop && !pop.hidden && !e.target.closest('#font-pop') && !e.target.closest('#font-btn')) toggleFontPop(false);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('font-pop') && !$('font-pop').hidden) { toggleFontPop(false); $('font-btn').focus(); } });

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
  function syncSwatches() {
    var c = tfit().color.toLowerCase();
    [].slice.call(document.querySelectorAll('[data-hex]')).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.hex.toLowerCase() === c); });
    var hx = $('tcolor-hex'); if (hx && document.activeElement !== hx) hx.value = c.toUpperCase();
    var pk = $('tcolor-pick'); if (pk && document.activeElement !== pk) pk.value = c;
  }
  panel.addEventListener('change', function (e) {
    if (e.target.name === 'bgtype') { bgState().type = e.target.value; view = 'preview'; bgRefresh(true); return; }
    if (e.target.id !== 'tcolor-hex') return;
    var v = e.target.value.trim(); if (v[0] !== '#') v = '#' + v;
    if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    if (/^#[0-9a-f]{6}$/i.test(v)) { tfit().color = v; refreshText(); syncSwatches(); } else e.target.value = tfit().color.toUpperCase();
  });
  panel.addEventListener('input', function (e) {
    if (e.target.id === 'fit-s') { fit().s = +e.target.value / 100; applyFit(); return; }
    if (e.target.id === 'fit-r') { fit().r = +e.target.value; applyFit(); return; }
    if (e.target.id === 'bg-c1') { bgState().c1 = e.target.value; bgRefresh(); return; }
    if (e.target.id === 'bg-c2') { bgState().c2 = e.target.value; bgRefresh(); return; }
    if (e.target.id === 'bg-angle') { bgState().angle = +e.target.value; bgRefresh(); return; }
    if (e.target.id === 'tfit-s') { tfit().s = +e.target.value / 100; $('tfit-s-out').textContent = e.target.value + '%'; if ($('logo-text')) applyFit(); else refreshText(); return; }
    if (e.target.id === 'tcolor-pick') { tfit().color = e.target.value; refreshText(); if ($('logo-text')) applyFit(); syncSwatches(); return; }
    if (e.target.id === 'font-q') { fshown = 60; renderFontList(); return; }
    if (e.target.id !== 'p-text') return;
    state.design.text = e.target.value;
    $('p-chars').textContent = e.target.value.length;
    hebrewWarn();
    var lt = $('logo-text');
    if (state.design.mode === 'upload' && lt && view === 'preview') {
      lt.textContent = e.target.value; lt.hidden = !e.target.value.trim(); applyFit(); return;
    }
    view = 'preview'; renderStage(); renderBuy();
  });
  panel.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cnt]');
    if (b) {
      var inp = $('p-count'), min = +inp.min || 1, cur = parseInt(inp.value, 10) || min;
      var step = p.pricing === 'packs' || p.min_qty < 10 ? 1 : (cur >= 100 ? 10 : 5);
      state.count = Math.max(min, cur + (+b.dataset.cnt) * step); inp.value = state.count; renderBuy();
    }
    var bh = e.target.closest('[data-bghex]');
    if (bh) { bgState().c1 = bh.dataset.bghex; var c1 = $('bg-c1'); if (c1) c1.value = bh.dataset.bghex.toLowerCase(); bgRefresh(); return; }
    var bp = e.target.closest('[data-bgpreset]');
    if (bp) { var pr = bp.dataset.bgpreset.split(','); bgState().c1 = pr[0]; bgState().c2 = pr[1]; $('bg-c1').value = pr[0].toLowerCase(); $('bg-c2').value = pr[1].toLowerCase(); bgRefresh(); return; }
    if (e.target.closest('[data-bgswap]')) { var bs = bgState(), t0 = bs.c1; bs.c1 = bs.c2; bs.c2 = t0; $('bg-c1').value = bs.c1.toLowerCase(); $('bg-c2').value = bs.c2.toLowerCase(); bgRefresh(); return; }
    var bd = e.target.closest('[data-bgdir]');
    if (bd) { bgState().angle = +bd.dataset.bgdir; var ar = $('bg-angle'); if (ar) ar.value = bgState().angle; bgRefresh(); return; }
    var sw = e.target.closest('[data-hex]');
    if (sw) { tfit().color = sw.dataset.hex; refreshText(); syncSwatches(); return; }
    if (e.target.closest('#font-btn')) { toggleFontPop(); return; }
    var ff = e.target.closest('[data-ff]');
    if (ff) { ffilter = ff.dataset.ff; fshown = 60; $('font-q').value = ''; [].slice.call(document.querySelectorAll('[data-ff]')).forEach(function (b) { b.setAttribute('aria-pressed', b === ff); }); renderFontList(); return; }
    if (e.target.closest('[data-more]')) { fshown += 60; renderFontList(); return; }
    var fo = e.target.closest('[data-font]');
    if (fo) {
      var fam = fo.dataset.font; tfit().font = fam;
      var fb = $('font-btn'); fb.firstChild.textContent = fam || 'Standard font';
      toggleFontPop(false); fb.focus(); refreshText(); return;
    }
    var tp = e.target.closest('[data-tpos]');
    if (tp) { var tt = tfit(); tt.x = 0; tt.y = { top: -30, middle: 0, bottom: 30 }[tp.dataset.tpos]; applyFit(); return; }
    var fb = e.target.closest('[data-fit]');
    if (fb) {
      var f = fit(), k = fb.dataset.fit;
      if (k === 'rl') f.r -= 90; if (k === 'rr') f.r += 90;
      if (k === 'center') { f.x = 0; f.y = 0; }
      if (k === 'reset') { f.s = 1; f.x = 0; f.y = 0; f.r = 0; }
      if (view !== 'preview') { view = 'preview'; renderStage(); renderThumbs(); }
      applyFit(); return;
    }
    if (e.target.id === 'up-clear') { localImg = null; delete state.design.path; delete state.design.file_name; delete state.design.fit; render(); }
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
  // full sheet proof with a watermark (customers can't print it)
  function openSheetProof() {
    var view = document.createElement('div');
    view.className = 'vzs-view';
    view.innerHTML = '<div class="vzs-bar"><b>Your sheet: 12 stickers, 2.5&quot; round</b><span class="grow"></span>' +
      '<button class="btn small" type="button" data-close>Back to editing</button>' +
      '<p class="vzs-note" style="flex-basis:100%">This is a preview with a watermark. We send you a proper proof before we print, and the printed stickers have no watermark.</p></div>' +
      '<div class="vzs-scroll"><div class="vzs-fit" id="sp-fit"></div></div>';
    view.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.body.appendChild(view);
    function fit() {
      var box = view.querySelector('.vzs-scroll'), el = view.querySelector('#sp-fit');
      if (!box) return;
      var s = Math.min(1, (box.clientWidth - 40) / 816);
      el.style.transform = 'scale(' + s + ')'; el.style.width = (816 * s) + 'px'; el.style.height = (1056 * s) + 'px';
    }
    VZ.sheet.sheetHTML(state.design, {
      templateUrl: function (name) { var t = p.templates.filter(function (x) { return x.name === name; })[0]; return t ? t.image_url : ''; },
      imageUrl: localImg || '', watermark: 'THE VENDORZ · PROOF'
    }).then(function (h) { view.querySelector('#sp-fit').innerHTML = h; fit(); });
    function close() { view.remove(); window.removeEventListener('resize', fit); document.removeEventListener('keydown', onKey); $('see-sheet').focus(); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    view.addEventListener('click', function (e) { if (e.target.closest('[data-close]') || e.target === view) close(); });
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', fit);
    view.querySelector('[data-close]').focus();
  }
  $('see-sheet').addEventListener('click', openSheetProof);

  $('thumbs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-view]'); if (!b) return;
    view = b.dataset.view; renderStage(); renderThumbs();
  });

  function pickFile(file) {
    if (localImg) URL.revokeObjectURL(localImg);
    localImg = /^image\//.test(file.type) && !/heic|heif/i.test(file.type) ? URL.createObjectURL(file) : null;
    state.design.file_name = file.name;
    state.design.fit = { s: 1, x: 0, y: 0, r: 0 };
    if (!state.design.tfit) state.design.tfit = { s: 1, x: 0, y: 30, color: 'dark' };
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
    $('p-price').innerHTML = p.showPrice && from.cents ? esc((p.pricing === 'packs' ? 'From ' : '') + money(from.cents) + ' ' + from.label.replace(/^\/ /, 'a ')) +
      (p.unit_note ? ' <span class="muted" style="font-weight:500">(' + esc(p.unit_note) + ')</span>' : '') : '';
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
    $('see-sheet').hidden = !(p.unit === 'sheet' && p.design_modes.length && VZ.sheet);
    render();

    var others = season.products.filter(function (x) { return x !== p; });
    if (others.length) {
      $('more').hidden = false;
      $('more-products').innerHTML = others.map(function (x) { return VZ.productCard(x, season); }).join('');
    }
  });
})();
