// Sticker sheet layout + rendering, shared by the admin (print) and the product page (watermarked proof).
// Layout measured from Koala's "Round Labels 2.5", 12 per sheet" template (an Avery-made Letter template):
// 8.5" x 11" page, 2.5" circles, 3 across x 4 down, 0.25" side margins and column gaps,
// 0.4375" top margin, 2.5417" from one row to the next.
(function () {
  var VZ = window.VZ = window.VZ || {};
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var LAYOUT = {
    name: 'Koala / Avery 2.5" round, 12 per sheet',
    page: { w: 8.5, h: 11 }, d: 2.5,
    xs: [0.25, 3.0, 5.75],
    ys: [0.4375, 2.979167, 5.520833, 8.0625]
  };

  // fonts (Google Fonts), shared with the product page list in fonts.js
  var INFO = {};
  (window.VZ_FONTS || []).forEach(function (f) { INFO[f[0]] = { h: f[2], b: f[3] }; });
  var loaded = {};
  function loadFont(fam) {
    if (!fam || loaded[fam]) return Promise.resolve();
    loaded[fam] = 1;
    return new Promise(function (res) {
      var l = document.createElement('link'); l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(fam).replace(/%20/g, '+') + (INFO[fam] && INFO[fam].b ? ':wght@400;700' : '') + '&display=block';
      l.onload = function () { (document.fonts ? document.fonts.load("20px '" + fam + "'").catch(function () {}) : Promise.resolve()).then(res); };
      l.onerror = res;
      document.head.appendChild(l);
    });
  }

  var svgCache = {};
  function fetchSvg(url) {
    if (!svgCache[url]) svgCache[url] = fetch(url).then(function (r) { return r.ok ? r.text() : ''; }).catch(function () { return ''; });
    return svgCache[url];
  }
  function halo(hex) {
    var n = parseInt(String(hex || '#1E1712').slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '0 0 .04in rgba(0,0,0,.75)' : '0 0 .05in #fff,0 0 .02in #fff';
  }
  // background: { type: 'none' | 'solid' | 'gradient', c1, c2, angle }
  function bgOf(d) {
    var b = (d && d.bg) || {}, hex = /^#[0-9a-f]{6}$/i;
    return { type: /^(solid|gradient)$/.test(b.type) ? b.type : 'none', c1: hex.test(b.c1 || '') ? b.c1 : '#FFFFFF', c2: hex.test(b.c2 || '') ? b.c2 : '#FFC931', angle: isFinite(+b.angle) ? +b.angle : 135 };
  }
  function bgCss(b) {
    if (b.type === 'solid') return b.c1;
    if (b.type === 'gradient') return 'linear-gradient(' + b.angle + 'deg,' + b.c1 + ',' + b.c2 + ')';
    return '';
  }
  // Recolor a template's outer circle with the chosen background
  function applyBgToSvg(svg, b) {
    if (b.type === 'none') return;
    var c = svg.querySelector('circle'); if (!c) return;
    if (b.type === 'solid') { c.setAttribute('fill', b.c1); return; }
    var ns = 'http://www.w3.org/2000/svg';
    var defs = svg.querySelector('defs') || svg.insertBefore(document.createElementNS(ns, 'defs'), svg.firstChild);
    var g = document.createElementNS(ns, 'linearGradient');
    var id = 'vzbg' + Math.random().toString(36).slice(2, 8);
    g.setAttribute('id', id); g.setAttribute('gradientTransform', 'rotate(' + (b.angle - 90) + ' .5 .5)');
    [[0, b.c1], [1, b.c2]].forEach(function (st) { var s = document.createElementNS(ns, 'stop'); s.setAttribute('offset', st[0]); s.setAttribute('stop-color', st[1]); g.appendChild(s); });
    defs.appendChild(g);
    c.setAttribute('fill', 'url(#' + id + ')');
  }
  function tstyle(d) {
    var t = (d && d.tfit) || {};
    return { font: t.font || '', color: /^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#1E1712', s: +t.s || 1, x: t.x == null ? 0 : +t.x, y: t.y == null ? 30 : +t.y };
  }
  function personalize(svgText, text, st, bg) {
    var doc = new DOMParser().parseFromString(svgText, 'image/svg+xml'), svg = doc.documentElement;
    if (!svg || svg.nodeName !== 'svg') return '';
    [].slice.call(svg.querySelectorAll('script,foreignObject')).forEach(function (n) { n.remove(); });
    [].slice.call(svg.querySelectorAll('text')).forEach(function (t) {
      if (!/your name here/i.test(t.textContent)) return;
      var val = (text || '').trim();
      t.textContent = val;
      var base = parseFloat(t.getAttribute('font-size')) || 22, len = Math.max(val.length, 1);
      t.setAttribute('font-size', ((len > 14 ? Math.max(11, base * 14 / len) : base) * st.s).toFixed(1));
      if (st.font) { t.setAttribute('font-family', "'" + st.font + "', sans-serif"); if (INFO[st.font] && !INFO[st.font].b) t.setAttribute('font-weight', '400'); }
      t.setAttribute('fill', st.color);
    });
    if (bg) applyBgToSvg(svg, bg);
    svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
    return new XMLSerializer().serializeToString(svg);
  }

  // One sticker's inner HTML, drawn inside a box that is exactly the circle (any size; units scale with --d).
  // opts: { templateUrl(name) -> url, imageUrl -> url for an uploaded logo }
  function stickerHTML(design, opts) {
    var d = design || {}, st = tstyle(d), text = (d.text || '').trim();
    var fontCss = st.font ? "font-family:'" + st.font.replace(/'/g, '') + "',sans-serif;" : '';
    var waitFont = loadFont(st.font);
    if (d.mode === 'template') {
      var url = opts.templateUrl(d.template);
      return Promise.all([url ? fetchSvg(url) : '', waitFont]).then(function (r) {
        return r[0] ? '<div class="vzs-svg">' + personalize(r[0], text, st, bgOf(d)) + '</div>' : '<div class="vzs-txt" style="' + fontCss + 'color:' + st.color + '">' + esc(text) + '</div>';
      });
    }
    if (d.mode === 'upload') {
      var f = d.fit || { s: 1, x: 0, y: 0, r: 0 };
      var img = opts.imageUrl ? '<img class="vzs-logo" src="' + esc(opts.imageUrl) + '" alt="" style="left:calc(50% + ' + (+f.x || 0) + '%);top:calc(50% + ' + (+f.y || 0) + '%);transform:translate(-50%,-50%) scale(' + (+f.s || 1) + ') rotate(' + (+f.r || 0) + 'deg)">' : '<div class="vzs-missing">Logo file not available</div>';
      var tx = text ? '<div class="vzs-ltxt" dir="auto" style="left:calc(50% + ' + st.x + '%);top:calc(50% + ' + st.y + '%);font-size:calc(var(--d) * .075 * ' + st.s + ');' + fontCss + 'color:' + st.color + ';text-shadow:' + halo(st.color) + '">' + esc(text) + '</div>' : '';
      return waitFont.then(function () { return '<div class="vzs-up">' + img + tx + '</div>'; });
    }
    return waitFont.then(function () {
      return '<div class="vzs-txt" dir="auto" style="font-size:calc(var(--d) * .075 * ' + st.s + ');' + fontCss + 'color:' + st.color + '">' + esc(text || ' ') + '</div>';
    });
  }

  // A full sheet (or several identical pages). Returns a Promise of an HTML string.
  // opts: templateUrl, imageUrl, pages (default 1), outlines (draw circle outlines), onlyOutlines (alignment test),
  //       watermark (text), offset {x,y} in inches (printer nudge)
  function sheetHTML(design, opts) {
    opts = opts || {};
    var L = LAYOUT, off = opts.offset || { x: 0, y: 0 }, pages = Math.max(1, Math.min(100, opts.pages || 1));
    var inner = opts.onlyOutlines ? Promise.resolve('') : stickerHTML(design, opts);
    var cellBg = !opts.onlyOutlines && design && design.mode !== 'template' ? bgCss(bgOf(design)) : '';
    return inner.then(function (sticker) {
      var cells = '';
      L.ys.forEach(function (y) {
        L.xs.forEach(function (x) {
          cells += '<div class="vzs-cell' + (opts.outlines || opts.onlyOutlines ? ' outline' : '') + '" style="left:' + (x + (+off.x || 0)) + 'in;top:' + (y + (+off.y || 0)) + 'in;width:' + L.d + 'in;height:' + L.d + 'in' + (cellBg ? ';background:' + cellBg : '') + '">' + sticker + '</div>';
        });
      });
      var wm = opts.watermark ? '<div class="vzs-wm" aria-hidden="true">' + new Array(40).join('<span>' + esc(opts.watermark) + '</span>') + '</div>' : '';
      var page = '<div class="vzs-page' + (opts.watermark ? ' proof' : '') + '">' + cells + wm + '</div>';
      return new Array(pages + 1).join(page);
    });
  }

  VZ.sheet = { LAYOUT: LAYOUT, sheetHTML: sheetHTML, stickerHTML: stickerHTML, loadFont: loadFont, bgOf: bgOf, bgCss: bgCss, applyBgToSvg: applyBgToSvg };
})();
