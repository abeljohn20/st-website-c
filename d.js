/* Version D: the photo behind the hero ends just past the top edge of the product window (see a-hero.css). */
(function () {
  var bg = document.querySelector('.hero-photo'), win = document.querySelector('.hero .dm-win');
  if (!bg || !win) return;
  function fit() {
    var top = win.getBoundingClientRect().top - bg.getBoundingClientRect().top;
    bg.style.setProperty('--photo-h', Math.round(top + 50) + 'px');      // solid white from 20px above the window's edge
  }
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('load', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
})();

/* Where the pointer goes the photo turns into dither: black halftone dots with nothing behind them, read live from
   the photo as it is drawn (the refract canvas), so they line up with the picture. It flows with the pointer: the
   pointer leaves a wake of dots along its path that thins out and fades, and the dots in the wake are dragged along in
   the direction the pointer was travelling, then ease back. A slow pointer leaves a round patch; a fast sweep leaves a
   long ribbon. Reduced motion: a plain patch under the pointer, no wake and no drag. */
(function () {
  var hero = document.querySelector('.hero'), bg = document.querySelector('.hero-photo'), src = bg && bg.querySelector('[data-refract]');
  if (!hero || !src || !src.getContext) return;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cv = document.createElement('canvas');
  cv.className = 'hero-dots';
  cv.setAttribute('aria-hidden', 'true');
  bg.appendChild(cv);
  var g = cv.getContext('2d'), small = document.createElement('canvas'), sg = small.getContext('2d', { willReadFrequently: true });
  var CELL = 7;                 // gap between dots, CSS pixels
  var R = 150;                  // reach of the pointer
  var LINGER = 1.1;             // seconds for the wake to fade to about a third
  var DRAG = 0.035;             // how far a dot is carried, per px/s of pointer speed
  var MAXDRAG = 16;             // and the most it can be carried, CSS pixels
  var FADE = 300;               // the dots thin out over the last stretch of the photo, where it fades to white
  var W = 0, H = 0, dpr = 1, cols = 0, rows = 0, heat, fx, fy, words = [];
  var mx = 0, my = 0, px = 0, py = 0, vx = 0, vy = 0, on = false, fresh = true, raf = 0, last = 0;
  function size() {
    var r = bg.getBoundingClientRect();
    W = Math.round(r.width); H = Math.round(r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, W * dpr); cv.height = Math.max(1, H * dpr);
    cols = Math.max(1, Math.ceil(W / CELL)); rows = Math.max(1, Math.ceil(H / CELL));
    small.width = cols; small.height = rows;
    heat = new Float32Array(cols * rows); fx = new Float32Array(cols * rows); fy = new Float32Array(cols * rows);
    words = [];                                                  // each line of the headline and subtext: the dots are rubbed out behind them
    Array.prototype.forEach.call(hero.querySelectorAll('h1, .hero-sub'), function (el) {
      var tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nd, rg = document.createRange();      // text only: a block's own box runs the full width
      while ((nd = tw.nextNode())) {
        rg.selectNodeContents(nd);
        Array.prototype.forEach.call(rg.getClientRects(), function (q) { if (q.width > 1) words.push([q.left - r.left, q.top - r.top, q.width, q.height]); });
      }
    });
  }
  function ease(v) { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); }
  // the pointer touches the field at (x, y): cells near it warm up and take on the pointer's velocity
  function stamp(x, y) {
    var c0 = Math.max(0, Math.floor((x - R) / CELL)), c1 = Math.min(cols - 1, Math.ceil((x + R) / CELL));
    var r0 = Math.max(0, Math.floor((y - R) / CELL)), r1 = Math.min(rows - 1, Math.ceil((y + R) / CELL));
    for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) {
      var dx = (c + 0.5) * CELL - x, dy = (r + 0.5) * CELL - y, f = ease(1 - Math.sqrt(dx * dx + dy * dy) / R), i = r * cols + c;
      if (f <= 0) continue;
      if (f > heat[i]) heat[i] = f;
      fx[i] += (vx - fx[i]) * f * 0.5; fy[i] += (vy - fy[i]) * f * 0.5;
    }
  }
  function frame(now) {
    raf = 0;
    var dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
    var t = still ? 0 : now / 1000;
    if (on) {
      if (fresh) { px = mx; py = my; fresh = false; }
      var sx = mx - px, sy = my - py, len = Math.sqrt(sx * sx + sy * sy);
      vx += (sx / dt - vx) * 0.35; vy += (sy / dt - vy) * 0.35;                   // smoothed pointer velocity, px/s
      if (still) { vx = vy = 0; }
      for (var n = Math.max(1, Math.ceil(len / (R * 0.3))), k = 1; k <= n; k++) stamp(px + sx * k / n, py + sy * k / n);      // along the whole path since last frame
      px = mx; py = my;
    }
    var keep = Math.exp(-dt / (still ? 0.15 : LINGER)), slack = Math.exp(-dt / 0.5), live = false;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    var d = null;
    try { if (src.width > 1) { sg.drawImage(src, 0, 0, cols, rows); d = sg.getImageData(0, 0, cols, rows).data; } } catch (e) { d = null; }
    g.fillStyle = '#141414';
    for (var r = 0, i = 0; r < rows; r++) for (var c = 0; c < cols; c++, i++) {
      var h = heat[i];
      if (h < 0.004) { if (h) { heat[i] = 0; fx[i] = fy[i] = 0; } continue; }
      heat[i] = h * keep; fx[i] *= slack; fy[i] *= slack;
      live = true;
      if (!d) continue;
      var x = (c + 0.5) * CELL, y = (r + 0.5) * CELL, n4 = i * 4;
      var dark = 1 - (d[n4] * 0.3 + d[n4 + 1] * 0.59 + d[n4 + 2] * 0.11) / 255;
      var ox = fx[i] * DRAG, oy = fy[i] * DRAG, ol = Math.sqrt(ox * ox + oy * oy);
      if (ol > MAXDRAG) { ox *= MAXDRAG / ol; oy *= MAXDRAG / ol; }
      var rr = CELL * 0.6 * Math.pow(dark, 1.25) * (0.55 + 0.45 * h) * (1 + 0.12 * Math.sin((x + y) * 0.03 - t * 1.4));      // dots shrink as the wake cools; a slow shimmer
      if (rr < 0.35) continue;
      if (rr > CELL * 0.7) rr = CELL * 0.7;
      var a = ease(h * 1.5) * ease((H - y) / FADE);
      if (a < 0.02) continue;
      g.globalAlpha = a;
      g.beginPath(); g.arc(x + ox * h, y + oy * h, rr, 0, 6.2832); g.fill();
    }
    g.globalAlpha = 1;
    if (live) {
      g.globalCompositeOperation = 'destination-out';            // rub the dots out behind the white text, soft-edged
      g.shadowColor = '#000'; g.shadowBlur = 20 * dpr; g.shadowOffsetX = 4000 * dpr; g.fillStyle = '#000';      // only the blurred shadow lands on the canvas: no hard edge
      for (var k2 = 0; k2 < words.length; k2++) { var w = words[k2]; for (var z = 0; z < 3; z++) g.fillRect(w[0] - 4000 - 4, w[1], w[2] + 8, w[3]); }
      g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowColor = 'transparent';
      g.globalCompositeOperation = 'source-over';
    }
    if (live || on) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  hero.addEventListener('pointermove', function (e) {
    var r = bg.getBoundingClientRect();
    mx = e.clientX - r.left; my = e.clientY - r.top;
    var inside = my >= 0 && my <= r.height;
    if (inside && !on) fresh = true;
    on = inside;
    kick();
  });
  hero.addEventListener('pointerleave', function () { on = false; kick(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) on = false; });
  window.addEventListener('resize', function () { size(); kick(); });
  if ('ResizeObserver' in window) new ResizeObserver(function () { size(); kick(); }).observe(bg);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
  window.addEventListener('load', size);
  size();
})();
