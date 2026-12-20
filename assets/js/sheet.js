// Sticker sheet layout + rendering, shared by the admin (print) and the product page (watermarked proof).
// Layout measured from Koala's own template file (koalapaper.com/get-template → "Round Labels 2.5"
// 12 per sheet", Round_2.5_12.pdf, made in Avery Design & Print), Dec 2026, at 96, 84 and 221 px/inch:
// 8.5" x 11" page, 2.5" circles, 3 across x 4 down.
//   across: 0.25" side margins, 0.25" between columns (pitch 2.75")       -> left edges 0.25, 3.00, 5.75
//   down:   7/16" top margin, 1/32" between rows (pitch 2-17/32" = 2.53125") -> top edges 0.4375, 2.96875, 5.5, 8.03125
//           (so the bottom margin is 15/32"; the layout is not centred top-to-bottom)
(function () {
  var VZ = window.VZ = window.VZ || {};
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var LAYOUT = {
    name: 'Koala / Avery 2.5" round, 12 per sheet',
    page: { w: 8.5, h: 11 }, d: 2.5,
    xs: [0.25, 3.0, 5.75],
    ys: [0.4375, 2.96875, 5.5, 8.03125],
    // Bleed: the sticker's background and edge are printed past the cut line so a slightly
    // off-center print or cut never leaves a white rim. 1/16" all round, but never past the
    // halfway point to the next sticker (rows are only 1/32" apart on this sheet, so 1/64" there).
    bleed: 0.0625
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
    if (!svg || svg.nodeName !== 'svg') return { svg: '', edge: '' };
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
    // The colour at the outside edge of the design (outer circle's stroke, or its fill) is used for the bleed
    var oc = svg.querySelector('circle'), edge = '';
    if (oc) {
      var sw = parseFloat(oc.getAttribute('stroke-width') || '0'), stc = oc.getAttribute('stroke');
      edge = stc && stc !== 'none' && sw > 0 ? stc : (oc.getAttribute('fill') || '');
      if (/^url\(/.test(edge)) edge = bg ? bgCss(bg) : '';
    }
    svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
    return { svg: new XMLSerializer().serializeToString(svg), edge: /^(#[0-9a-f]{3,8}|[a-z]+|linear-gradient\([^"<>;]*\))$/i.test(edge) ? edge : '' };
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
        if (!r[0]) return '<div class="vzs-txt" style="' + fontCss + 'color:' + st.color + '">' + esc(text) + '</div>';
        var out = personalize(r[0], text, st, bgOf(d));
        return '<div class="vzs-svg" data-edge="' + esc(out.edge) + '">' + out.svg + '</div>';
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
    var ox = 0, oy = 0, b = opts.onlyOutlines ? 0 : L.bleed, f = function (n) { return +n.toFixed(4); };
    // how far a sticker may bleed toward each side: up to b, never past half the gap to its neighbour (page edge = whole margin)
    function room(list, i, edgeTotal) {
      var before = i === 0 ? list[0] : (list[i] - (list[i - 1] + L.d)) / 2;
      var after = i === list.length - 1 ? edgeTotal - (list[i] + L.d) : (list[i + 1] - (list[i] + L.d)) / 2;
      return [Math.max(0, Math.min(b, before)), Math.max(0, Math.min(b, after))];
    }
    return inner.then(function (sticker) {
      var cells = '';
      var m = /data-edge="([^"]*)"/.exec(sticker);
      var backdrop = opts.onlyOutlines ? '' : design && design.mode === 'template' ? (m && m[1] ? m[1].replace(/&amp;/g, '&') : '#fff') : (bgCss(bgOf(design)) || '#fff');
      L.ys.forEach(function (y, yi) {
        var ry = room(L.ys, yi, L.page.h);
        L.xs.forEach(function (x, xi) {
          var rx = room(L.xs, xi, L.page.w);
          var cell = '<div class="vzs-cell' + (b ? ' bled' : '') + (opts.onlyOutlines ? ' cut' : opts.outlines ? ' outline' : '') + '" style="left:' + b + 'in;top:' + b + 'in;width:' + L.d + 'in;height:' + L.d + 'in">' + sticker + '</div>';
          if (!b) { cells += cell.replace('left:0in;top:0in', 'left:' + f(x + ox) + 'in;top:' + f(y + oy) + 'in'); return; }
          // clip box (the bleed limits) > bleed circle (backdrop colour) > the 2.5" sticker itself
          cells += '<div class="vzs-clip" style="left:' + f(x + ox - rx[0]) + 'in;top:' + f(y + oy - ry[0]) + 'in;width:' + f(L.d + rx[0] + rx[1]) + 'in;height:' + f(L.d + ry[0] + ry[1]) + 'in">' +
            '<div class="vzs-bleed" style="left:' + f(rx[0] - b) + 'in;top:' + f(ry[0] - b) + 'in;width:' + f(L.d + 2 * b) + 'in;height:' + f(L.d + 2 * b) + 'in;background:' + backdrop + '">' + cell + '</div></div>';
        });
      });
      // printer calibration: shift and stretch the whole layout (stretch is 100 = exact)
      var sx = +off.sx || 100, sy = +off.sy || 100, cal = 'translate(' + (+off.x || 0) + 'in,' + (+off.y || 0) + 'in)' + (sx !== 100 || sy !== 100 ? ' scale(' + sx / 100 + ',' + sy / 100 + ')' : '');
      if (opts.onlyOutlines) cells += guides();
      cells = '<div class="vzs-cal" style="transform:' + cal + '">' + cells + '</div>';
      var wm = opts.watermark ? '<div class="vzs-wm" aria-hidden="true">' + new Array(40).join('<span>' + esc(opts.watermark) + '</span>') + '</div>' : '';
      var page = '<div class="vzs-page' + (opts.watermark ? ' proof' : '') + '">' + cells + wm + '</div>';
      return new Array(pages + 1).join(page);
    });
  }

  // Alignment test extras: rings 1/32" inside and outside each cut line, centre crosses, and
  // so you can read how far off a test print is.
  function guides() {
    var L = LAYOUT, h = '', r = L.d / 2, t = 1 / 32;
    L.ys.forEach(function (y) {
      L.xs.forEach(function (x) {
        [-t, t].forEach(function (dd) {
          h += '<div class="vzs-ring" style="left:' + (x - dd) + 'in;top:' + (y - dd) + 'in;width:' + (L.d + 2 * dd) + 'in;height:' + (L.d + 2 * dd) + 'in"></div>';
        });
        h += '<div class="vzs-cross" style="left:' + (x + r) + 'in;top:' + (y + r) + 'in"></div>';
      });
    });
    h += '<div class="vzs-testnote">Alignment test · ' + esc(L.name) + ' · solid line = cut line, dotted rings = 1/32" in and out · print at 100% / Actual size, margins None</div>';
    return h;
  }

  VZ.sheet = { LAYOUT: LAYOUT, sheetHTML: sheetHTML, stickerHTML: stickerHTML, loadFont: loadFont, bgOf: bgOf, bgCss: bgCss, applyBgToSvg: applyBgToSvg };
})();
