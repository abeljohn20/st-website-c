// The hero's background: track lanes made of dots, bending over the headline, that assemble into an even grid as you scroll.
// (Earlier tries, kept elsewhere: the photo's runner in dots is option 2 of site-e/heroes.js; a full stadium oval round the text was replaced by this.)
// Styles are in dots-hero.css; the section carries class="hero ho-2".
(function () {
  var hero = document.querySelector('.hero'), bg = hero && hero.querySelector('.hero-bg'), frame = hero && hero.querySelector('.frame');
  if (!bg || !frame) return;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var W = 0, H = 0, fl = 0, fr = 0, wide = false;

  function ease(v) { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); }
  function measure() {
    var b = bg.getBoundingClientRect(), f = frame.getBoundingClientRect();
    W = Math.round(b.width); H = Math.round(b.height);
    fl = Math.round(f.left - b.left); fr = Math.round(f.right - b.left);
    wide = window.innerWidth >= 1280;                           // the frame lines are only drawn from this width up
  }

  /* Track lanes in dots. Rows of evenly spaced dots bend over the headline like the curve of a running track and come
     down either side as straight lanes (the same shape as the "track lanes" hero option, site-e/heroes.js option 1,
     which drew them as hairlines). On wide screens the inside lane stands exactly where the page's frame lines are,
     and takes their place down the hero. A short run of darker dots goes round one lane: the runner.
     Crisp on purpose: no scatter, no jitter, the dots hold still on their lines.
     On load the dots fly in from outside the hero and land on the lanes. As you scroll, every dot leaves its lane and
     takes its place in a plain even grid, and the rest of the grid's dots grow in around them. */
  var arrived = false;               // the arrival on load has played: a rebuild after a resize does not play it again
  function dots() {
    var cv = document.createElement('canvas');
    cv.className = 'ho-canvas ho-fade';
    bg.appendChild(cv);
    var dpr = Math.min(window.devicePixelRatio || 1, 2), g = cv.getContext('2d');
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    var small = W < 700;
    var GAP = small ? 7 : 8;          // the grid the dots end up in
    var LANES = small ? 4 : 6;        // lane lines
    var LANE_W = small ? 9 : W < 1280 ? 14 : 22;      // the width of a lane
    var STEP = small ? 5 : 6;         // gap between the dots of a lane line
    var DOT = 1.2;                    // radius of a lane dot
    var INK = 0.42;                   // opacity of the lane dots (ink #141414); the outer lanes are lighter
    var PACE = 18;                    // seconds the runner takes to go round his lane
    var RUNNER_LEN = 0.035;           // the runner's length, as a share of the lane
    var ARRIVE = 1.4;                 // seconds a dot takes to fly in from outside the hero on load...
    var ARRIVE_SPREAD = 0.8;          // ...and the spread of their starting times
    var raf = 0, alive = true, list = [], born = 0, flying = !arrived && !still;

    function build() {
      var cx = (fl + fr) / 2, half = wide ? (fr - fl) / 2 - 0.5 : W / 2 - (LANES - 1) * LANE_W - 6;
      var bend = Math.min(H - 40, wide ? 340 : 280), top = wide ? 26 : 16, pts = [], i;
      for (var k = 0; k < LANES; k++) {
        // lane k: up the left side, over the top in half an ellipse, down the right side; dots at even gaps all the way
        var rx = half + k * LANE_W, ry = bend - top + k * 5, arc = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry))) / 2;
        var total = 2 * (H - bend) + arc, n = Math.round(total / STEP), px = 0, py = 0, seg = [], acc = 0, prev = null;
        for (var m = 0; m <= 720; m++) {                           // the path, finely: so the dots can be set at even distances along it
          var u = m / 720 * total, x, y;
          if (u < H - bend) { x = cx - rx; y = H - u; }
          else if (u < H - bend + arc) { var an = Math.PI - Math.PI * (u - (H - bend)) / arc; x = cx + rx * Math.cos(an); y = bend - ry * Math.sin(an); }
          else { x = cx + rx; y = bend + (u - (H - bend) - arc); }
          if (prev) acc += Math.sqrt((x - prev[0]) * (x - prev[0]) + (y - prev[1]) * (y - prev[1]));
          seg.push([x, y, acc]); prev = [x, y];
        }
        for (i = 0, m = 0; i <= n; i++) {
          var want = acc * i / n;
          while (m < seg.length - 2 && seg[m + 1][2] < want) m++;
          var f = (want - seg[m][2]) / Math.max(1e-6, seg[m + 1][2] - seg[m][2]);
          px = seg[m][0] + (seg[m + 1][0] - seg[m][0]) * f; py = seg[m][1] + (seg[m + 1][1] - seg[m][1]) * f;
          if (px < -3 || px > W + 3 || py < -3) continue;
          pts.push({ x: px, y: py, lane: k, u: i / n });
        }
      }
      hero.style.setProperty('--bend', H + 'px');                  // the frame lines are hidden down the hero: the inside lane stands in for them

      // give each lane dot a place in the final grid: the place it is standing on, or the nearest free one
      var cols = Math.ceil(W / GAP), rows = Math.ceil(H / GAP), taken = new Uint8Array(cols * rows);
      function place(px2, py2) {
        var c0 = Math.min(cols - 1, Math.max(0, (px2 / GAP) | 0)), r0 = Math.min(rows - 1, Math.max(0, (py2 / GAP) | 0));
        for (var dd = 0; dd < Math.max(cols, rows); dd++) {
          for (var rr = r0 - dd; rr <= r0 + dd; rr++) {
            if (rr < 0 || rr >= rows) continue;
            var edge = rr === r0 - dd || rr === r0 + dd;
            for (var cc = c0 - dd; cc <= c0 + dd; cc += edge ? 1 : Math.max(1, 2 * dd)) {
              if (cc < 0 || cc >= cols || taken[rr * cols + cc]) continue;
              taken[rr * cols + cc] = 1;
              return rr * cols + cc;
            }
          }
        }
        return -1;
      }
      list = [];
      var far = Math.sqrt(W * W + H * H) / 2 + 30;
      for (i = 0; i < pts.length; i++) {
        var at = place(pts[i].x, pts[i].y);
        if (at < 0) break;
        // on load the dot comes from outside the hero, out along the line from the middle of the hero through its place
        var ang = Math.atan2(pts[i].y - H * 0.45, pts[i].x - W / 2) + (Math.random() - 0.5) * 0.5, reach = far + Math.random() * 200;
        list.push({ sx: pts[i].x, sy: pts[i].y, gx: ((at % cols) + 0.5) * GAP, gy: (((at / cols) | 0) + 0.5) * GAP, lag: Math.random(), lane: pts[i].lane, u: pts[i].u,
          spare: false, fade: ease((H - pts[i].y) / 170), ox: W / 2 + Math.cos(ang) * reach, oy: H * 0.45 + Math.sin(ang) * reach, late: pts[i].u * 0.5 + Math.random() * (ARRIVE_SPREAD - 0.5) + pts[i].lane * 0.05 });
      }
      // every other place in the grid gets a dot that is not on a lane: it is not there at rest, and grows in where it
      // stands as the lanes come apart
      for (i = 0; i < taken.length; i++) {
        if (taken[i]) continue;
        var sx0 = ((i % cols) + 0.5) * GAP, sy0 = (((i / cols) | 0) + 0.5) * GAP;
        list.push({ sx: sx0, sy: sy0, gx: sx0, gy: sy0, lag: Math.random(), lane: -1, u: 0, spare: true, fade: 1, ox: 0, oy: 0, late: 0 });
      }
    }
    function draw(now) {
      raf = 0;
      if (!alive) return;
      var p = Math.min(1, window.scrollY / (H * 0.55)), t = still ? 0 : now / 1000, pe = ease(p);
      if (flying) { if (!born) born = t; else if (t - born > ARRIVE + ARRIVE_SPREAD + 0.9) { flying = false; arrived = true; } }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      var paths = [], hot = new Path2D(), rest = new Path2D(), headU = still ? 0.62 : (t / PACE) % 1, runLane = Math.min(2, LANES - 1);
      for (var L = 0; L < LANES; L++) paths.push(new Path2D());
      for (var i = 0; i < list.length; i++) {
        var o = list[i], q = ease(p * 1.5 - o.lag * 0.5), x = o.sx + (o.gx - o.sx) * q, y = o.sy + (o.gy - o.sy) * q;
        if (flying && !o.spare) {                                   // on load: flying in from outside, slowing as it lands
          var e = (t - born - o.late) / ARRIVE;
          if (e <= 0) continue;
          if (e < 1) { e = 1 - Math.pow(1 - e, 3); x = o.ox + (x - o.ox) * e; y = o.oy + (y - o.oy) * e; }
        }
        if (y < -2 || y > H + 2) continue;
        var rad = o.spare ? 0.85 * q * ease((H - y) / 160 + 0.15) : (DOT + (0.85 - DOT) * q) * (o.fade + (ease((H - y) / 160 + 0.15) - o.fade) * q);
        if (rad < 0.2) continue;
        var pth = rest;
        if (!o.spare) {
          var du = o.u - headU; du -= Math.round(du);
          pth = o.lane === runLane && du < 0 && du > -RUNNER_LEN && q < 0.5 ? hot : paths[o.lane];
        }
        pth.moveTo(x + rad, y); pth.arc(x, y, rad, 0, 6.2832);
      }
      var grid = 0.2;                                              // opacity of the assembled grid
      g.fillStyle = '#141414';
      for (L = 0; L < LANES; L++) { g.globalAlpha = INK * (1 - L * 0.11) * (1 - pe) + grid * pe; g.fill(paths[L]); }
      g.globalAlpha = grid; g.fill(rest);
      g.globalAlpha = 0.95; g.fill(hot);
      if (!still && (flying || (p < 1 && window.scrollY < H))) raf = requestAnimationFrame(draw);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(draw); }
    build();
    window.addEventListener('scroll', kick, { passive: true });
    kick();
    return function () { alive = false; cancelAnimationFrame(raf); window.removeEventListener('scroll', kick); hero.style.removeProperty('--bend'); };
  }

  var undo = null;
  function show() {
    if (undo) undo();
    while (bg.firstChild) bg.removeChild(bg.firstChild);
    measure();
    undo = dots();
  }
  var rt = 0, lw = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth === lw) return;                         // a phone's address bar hiding is not a resize worth redrawing for
    lw = window.innerWidth;
    clearTimeout(rt); rt = setTimeout(show, 150);
  });
  if (document.readyState === 'complete') show(); else window.addEventListener('load', show);
})();
