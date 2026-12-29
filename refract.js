// Hero refraction: the clean photo seen through diagonal glass bands. Still by default;
// the bands shift a little with the cursor. Canvas 2D, so it also runs when the page is opened as a file.
// If anything fails, the static hero image set in CSS stays visible.
(function () {
  var canvas = document.querySelector('[data-refract]');
  if (!canvas || !canvas.getContext) return;
  var hero = canvas.parentElement;
  var ctx = canvas.getContext('2d');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Placement of the photo in the Figma frame (1280 x 740): photo is 1817 x 1023 at (-6, -283).
  var FRAME_W = 1280, FRAME_H = 740, IMG_X = -6, IMG_Y = -283;
  var ANGLE = 47.7 * Math.PI / 180;       // direction the band edges run, measured up from horizontal
  var BAND = 244;                         // band width at 1280, measured across the bands
  var AMOUNT = 58;                        // how far the picture jumps at a band edge, px at 1280
  var SPLIT = [-0.13, 0, 0.13];           // red, green, blue bend by slightly different amounts
  var CENTER = [0.389, 0.512];            // where the pattern is anchored, as a share of the hero

  var img = new Image();
  var layers = null;                      // photo with the dark fade, split into R, G and B
  var W = 0, H = 0, dpr = 1, scale = 1;
  var mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  var visible = true, raf = 0, last = 0;
  // Load intro: the bands roll in as a wave behind frosted glass, then settle into the still hero.
  var INTRO_MS = 2800, introStart = -1, intro = reduce ? 0 : 1;   // intro: 1 = full wave and frost, 0 = settled

  function buildLayers() {
    var tints = ['#ff0000', '#00ff00', '#0000ff'];
    layers = tints.map(function (tint) {
      var c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      var x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      // Same fade as the Figma layer: black at the bottom, clear at the top.
      var g = x.createLinearGradient(0, c.height, 0, 0);
      g.addColorStop(0.0696, 'rgba(0,0,0,1)');
      g.addColorStop(0.9996, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
      x.globalCompositeOperation = 'multiply';
      x.fillStyle = tint; x.fillRect(0, 0, c.width, c.height);
      return c;
    });
  }

  function resize() {
    var r = hero.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    scale = Math.max(W / FRAME_W, H / FRAME_H);
  }

  function draw(time) {
    mouse.x += (mouse.tx - mouse.x) * 0.06;
    mouse.y += (mouse.ty - mouse.y) * 0.06;

    if (introStart >= 0) {
      var it = Math.min(1, (time - introStart) / INTRO_MS);
      intro = Math.pow(1 - it, 3);
      if (it >= 1) intro = 0;
    }
    // Frost: a blur over the whole glass that clears as the wave settles.
    canvas.style.filter = intro > 0.004 ? 'blur(' + (intro * 18).toFixed(1) + 'px)' : '';
    canvas.style.transform = intro > 0.004 ? 'scale(' + (1 + intro * 0.06).toFixed(4) + ')' : '';

    var ang = ANGLE + mouse.x * 0.035;
    var nx = Math.sin(ang), ny = Math.cos(ang);           // across the bands
    var dx = Math.cos(ang), dy = -Math.sin(ang);          // along the bands
    var w = BAND * scale;
    var amount = AMOUNT * scale + mouse.y * 10 * scale;
    var phase = mouse.x * 0.14 + intro * 1.5;         // bands sweep across, easing to rest
    var cx = CENTER[0] * W, cy = CENTER[1] * H;
    var cDot = cx * nx + cy * ny;

    // Undistorted placement of the photo, anchored top centre like the CSS fallback.
    var ox = W / 2 + (IMG_X - FRAME_W / 2) * scale, oy = IMG_Y * scale;
    var iw = img.naturalWidth * scale, ih = img.naturalHeight * scale;

    // Range of bands that touch the canvas.
    var corners = [[0, 0], [W, 0], [0, H], [W, H]], lo = Infinity, hi = -Infinity;
    corners.forEach(function (p) {
      var u = (p[0] * nx + p[1] * ny - cDot) / w - phase;
      if (u < lo) lo = u; if (u > hi) hi = u;
    });
    var L = W + H;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    
    for (var k = Math.floor(lo); k <= Math.floor(hi); k++) {
      var d0 = (k + phase) * w, d1 = d0 + w + 0.6;        // small overlap hides hairline seams
      var ax = cx + nx * d0, ay = cy + ny * d0, bx = cx + nx * d1, by = cy + ny * d1;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ax - dx * L, ay - dy * L); ctx.lineTo(ax + dx * L, ay + dy * L);
      ctx.lineTo(bx + dx * L, by + dy * L); ctx.lineTo(bx - dx * L, by - dy * L);
      ctx.closePath(); ctx.clip();
      ctx.globalCompositeOperation = 'source-over'; ctx.fillRect(0, 0, W, H);   // clear the overlap so seams do not add up
      ctx.globalCompositeOperation = 'lighter';
      for (var c = 0; c < 3; c++) {
        // Inside one band the bend is linear, so it is a single affine transform of the photo.
        var A = amount * (1 + intro * 0.9 * Math.sin(time * 0.0042 - k * 1.15)) * (1 + SPLIT[c] * (1 + intro * 2.5));   // each band swells in turn
        var g = A / w, h = g / (1 + g);
        var m11 = 1 - h * nx * nx, m12 = -h * nx * ny, m22 = 1 - h * ny * ny;
        var s = -A * (cDot / w + phase + k + 0.5);        // source = M * p + n * s
        var tx = nx * s, ty = ny * s;
        var ex = -(m11 * tx + m12 * ty), ey = -(m12 * tx + m22 * ty);
        ctx.setTransform(dpr * m11, dpr * m12, dpr * m12, dpr * m22, dpr * ex, dpr * ey);
        ctx.drawImage(layers[c], ox, oy, iw, ih);
      }
      ctx.restore();
    }
  }

  function loop(time) {
    raf = 0;
    if (!visible) return;
    if (introStart < 0) introStart = time;
    if (time - last > 30) { last = time; draw(time); }
    // Still unless the cursor is moving it: stop once it has settled.
    if (intro === 0 && Math.abs(mouse.tx - mouse.x) < 0.001 && Math.abs(mouse.ty - mouse.y) < 0.001) return;
    raf = requestAnimationFrame(loop);
  }
  function start() { if (!raf && visible && !reduce) raf = requestAnimationFrame(loop); }

  img.onload = function () {
    try {
      buildLayers(); resize(); draw(performance.now());
    } catch (e) { return; }
    canvas.classList.add('is-on');
    window.addEventListener('resize', function () { resize(); draw(performance.now()); });
    if (reduce) return;
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      mouse.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      mouse.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      start();
    });
    hero.addEventListener('pointerleave', function () { mouse.tx = 0; mouse.ty = 0; start(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        visible = en[0].isIntersecting; start();
      }).observe(hero);
    }
    document.addEventListener('visibilitychange', function () {
      visible = !document.hidden; start();
    });
    start();
  };
  img.src = 'assets/hero-runner-bg.png';
})();
