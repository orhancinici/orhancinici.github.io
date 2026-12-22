// Ana ekran: noktadan kar tanesine.
// Dağınık hâlde noktalar, harfleri görünmeyen bir Arapça sayfanın noktalarıdır:
// tekli, ikili, üçlü. Kırmızı şerit okuma yönünde sağdan sola geçer; sağında
// kalan (okunmuş) noktalar altı kollu, dallanan bir kar tanesinde toplanır.
// Fare alanın üstündeyken şeridi fare sürer.
(function () {
    'use strict';

    var canvas = document.querySelector('.field');
    if (!canvas || !canvas.getContext) return;
    var hero = canvas.closest('.hero');
    var ctx = canvas.getContext('2d');

    var REST_LEFT = 6.5, REST_RIGHT = 1.6;   // uçlarda bekleme (sn)
    var CROSS = 6;                           // bir geçişin süresi (sn)

    var W = 0, H = 0, dots = [], colors = {}, wide = 28;
    var strip = { x: 0, v: 0, on: 0 };      // on: görünürlük; şerit durunca söner
    var auto = { dir: -1, rest: .7 };
    var pointer = null;                      // fare alan içindeyse x konumu

    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function smooth(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }
    function mix(a, b, k) { return a + (b - a) * k; }

    // Tohumlu rastgelelik: her ziyarette aynı sayfa
    function rng(seed) {
        return function () {
            seed = (seed + 0x6D2B79F5) | 0;
            var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /* Kar tanesi: bir kolun dalları, altı yöne çoğaltılır.
       Dal: [koldaki yeri, uzunluğu, nokta boyu] kol uzunluğuna oranla */
    var BRANCHES = [[.27, .13, .62], [.42, .30, .8], [.58, .235, .74], [.735, .15, .64], [.865, .075, .52]];
    function snowflake(L, unit) {
        var arm = [];
        function line(x, y, a, len, size, from) {
            var step = unit * size * 2.35, n = Math.max(1, Math.round((len - from) / step));
            for (var i = 0; i < n; i++) {
                var d = from + (i + .5) * (len - from) / n;
                arm.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, a: a, r: unit * size * (1 - .28 * d / len) });
            }
        }
        line(0, 0, 0, L, 1, L * .1);
        BRANCHES.forEach(function (b) {
            [1, -1].forEach(function (side) {
                var a = side * Math.PI / 3, x = L * b[0];
                line(x, 0, a, L * b[1], b[2], unit * 1.25);
                // En uzun dalın üstünde iki küçük sürgün
                if (b[1] > .25) {
                    var tx = x + Math.cos(a) * L * b[1] * .56, ty = Math.sin(a) * L * b[1] * .56;
                    line(tx, ty, 0, L * .105, .5, unit * .9);
                    line(tx, ty, side * 2 * Math.PI / 3, L * .105, .5, unit * .9);
                }
            });
        });
        var all = [];
        for (var k = 0; k < 6; k++) {
            var t = k * Math.PI / 3 - Math.PI / 2, c = Math.cos(t), s = Math.sin(t);
            arm.forEach(function (p) { all.push({ hx: p.x * c - p.y * s, hy: p.x * s + p.y * c, ha: p.a + t, hr: p.r }); });
            // Göbek: kolların arasında altı nokta
            all.push({ hx: Math.cos(t + Math.PI / 6) * L * .115, hy: Math.sin(t + Math.PI / 6) * L * .115, ha: t + Math.PI / 6, hr: unit * .92 });
        }
        return all;
    }

    /* Sayfa: satırlara dizilmiş nokta öbekleri. Harfler yok, yalnız noktaları var */
    function page(n, unit) {
        var r = rng(19), rows = Math.max(5, Math.round(H / 62)), gap = H / rows, out = [];
        var per = n / rows, x, y, base, left;
        for (var i = 0; i < rows; i++) {
            base = gap * (i + .5);
            left = Math.round(per * (i + 1)) - Math.round(per * i);
            var words = [], total = left;
            while (left > 0) { var g = Math.min(left, [1, 1, 2, 2, 3][Math.floor(r() * 5)]); words.push(g); left -= g; }
            // Son satır kısa biter; sağ alt köşe durdurma düğmesine kalır
            var end = i === rows - 1, edge = end ? 96 : 12, step = (W - 12 - edge) * (end ? .7 : .98) / words.length;
            words.forEach(function (g, w) {
                x = W - edge - step * (w + .5) + (r() - .5) * step * .55;
                y = base + (r() < .55 ? -1 : 1) * gap * (.1 + r() * .16);
                var u = unit * (.62 + r() * .16), d = u * 1.55;
                if (g === 1) out.push([x, y, u]);
                else if (g === 2) out.push([x - d, y + .6, u], [x + d, y - .6, u]);
                else out.push([x - d, y, u], [x + d, y, u], [x, y - d * 1.25, u]);
            });
        }
        return out;
    }

    function measure() {
        var rect = canvas.getBoundingClientRect();
        if (!rect.width) return;
        var dpr = Math.min(2, window.devicePixelRatio || 1), old = W ? strip.x / W : 1;
        W = rect.width; H = rect.height;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        var L = Math.min(W * .4, H * .43, 250), unit = Math.max(3.2, L * .036);
        wide = clamp(W * .014, 7, 12);
        var cx = W * .5, cy = H * .5, r = rng(5), before = dots;
        dots = snowflake(L, unit);
        var slots = page(dots.length, unit);
        // Sayfanın sağındaki nokta tanenin sağına gider: iki dizi de x'e göre eşlenir
        dots.sort(function (a, b) { return b.hx - a.hx; });
        slots.sort(function (a, b) { return b[0] - a[0]; });
        dots.forEach(function (d, i) {
            d.hx += cx; d.hy += cy;
            d.ax = slots[i][0]; d.ay = slots[i][1]; d.ar = slots[i][2];
            d.aa = 1.36 + (r() - .5) * .22;                    // kalemin sabit açısı
            while (d.ha - d.aa > Math.PI / 2) d.ha -= Math.PI; // eşkenar dörtgen: kısa yoldan dön
            while (d.ha - d.aa < -Math.PI / 2) d.ha += Math.PI;
            d.at = (d.hx + d.ax) / 2;                          // şerit buradan geçince yola çıkar
            d.rate = 1.7 + r() * 1.7;
            d.bend = (r() - .5) * 46;
            d.k = before[i] ? before[i].k : 0;
        });
        strip.x = old * W;
        readColors();
    }

    function readColors() {
        var cs = getComputedStyle(canvas);
        function v(n) { return cs.getPropertyValue(n).trim(); }
        colors = { dot: v('--dot'), loose: v('--dot-loose'), strip: v('--c-band'), on: v('--c-on-band') };
    }

    function rhomb(x, y, r, a, flat) {
        var c = Math.cos(a) * r, s = Math.sin(a) * r, f = flat;
        ctx.moveTo(x + c, y + s); ctx.lineTo(x - s * f, y + c * f);
        ctx.lineTo(x - c, y - s); ctx.lineTo(x + s * f, y - c * f); ctx.closePath();
    }

    function step(dt) {
        // Şeridin hedef hızı: fare varsa ona doğru, yoksa ağır ve düzenli geçiş
        var want;
        if (pointer !== null) {
            want = clamp((pointer - strip.x) * 9, -W * 2.4, W * 2.4);
        } else if (auto.rest > 0) {
            auto.rest -= dt; want = 0;
        } else {
            var end = auto.dir < 0 ? 0 : W, left = Math.abs(end - strip.x);
            want = auto.dir * Math.min(W / CROSS, left * 1.6 + 3);
            if (left < .6) { strip.x = end; want = 0; auto.rest = auto.dir < 0 ? REST_LEFT : REST_RIGHT; auto.dir = -auto.dir; }
        }
        strip.v += (want - strip.v) * Math.min(1, dt * (pointer !== null ? 12 : 3.2));
        strip.x = clamp(strip.x + strip.v * dt, 0, W);

        var on = pointer !== null ? 1 : smooth(Math.abs(strip.v) / (W / CROSS) * 1.8);
        strip.on += (on - strip.on) * Math.min(1, dt * 6);

        dots.forEach(function (d) {
            d.k += ((d.at > strip.x + 1 ? 1 : 0) - d.k) * (1 - Math.exp(-d.rate * dt * 1.5));
        });
    }

    function draw() {
        ctx.clearRect(0, 0, W, H);
        var put = dots.map(function (d) {
            var k = smooth(d.k), arc = Math.sin(k * Math.PI) * d.bend;
            return { x: mix(d.ax, d.hx, k), y: mix(d.ay, d.hy, k) + arc, r: mix(d.ar, d.hr, k) * 1.18, a: mix(d.aa, d.ha, k), f: mix(.9, .6, k), k: k };
        });
        ctx.fillStyle = colors.loose; ctx.beginPath();
        put.forEach(function (p) { if (p.k < .5) rhomb(p.x, p.y, p.r, p.a, p.f); }); ctx.fill();
        ctx.fillStyle = colors.dot; ctx.beginPath();
        put.forEach(function (p) { if (p.k >= .5) rhomb(p.x, p.y, p.r, p.a, p.f); }); ctx.fill();

        // Şerit; altındaki noktalar kâğıt rengine döner
        if (strip.on < .02) return;
        var w = wide * mix(.3, 1, strip.on), x = clamp(strip.x - w / 2, 0, W - w);
        ctx.globalAlpha = strip.on;
        ctx.fillStyle = colors.strip; ctx.fillRect(x, 0, w, H);
        ctx.save(); ctx.beginPath(); ctx.rect(x, 0, w, H); ctx.clip();
        ctx.fillStyle = colors.on; ctx.beginPath();
        put.forEach(function (p) { if (p.x + p.r > x && p.x - p.r < x + w) rhomb(p.x, p.y, p.r, p.a, p.f); });
        ctx.fill(); ctx.restore();
        ctx.globalAlpha = 1;
    }

    /* Zaman yalnız alan ekrandayken ilerler */
    var last = 0, raf = 0, visible = true;
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var playing = !still;

    function active() { return visible && !document.hidden && (playing || (pointer !== null && !still)); }
    function tick(now) {
        raf = 0;
        if (last) step(Math.min(.05, (now - last) / 1000));
        last = now;
        draw();
        run();
    }
    function run() {
        if (active()) { if (!raf) raf = requestAnimationFrame(tick); }
        else { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }
    }

    // Fare (ya da parmak) şeridi sürer; ayrılınca şerit okumayı sola doğru tamamlar
    function follow(e) {
        pointer = clamp(e.clientX - canvas.getBoundingClientRect().left, 0, W);
        run();
    }
    function release() {
        if (pointer === null) return;
        pointer = null; auto.dir = -1; auto.rest = .5;
        run();
    }
    canvas.addEventListener('pointerenter', follow);
    canvas.addEventListener('pointermove', follow);
    canvas.addEventListener('pointerleave', release);
    canvas.addEventListener('pointercancel', release);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'field-toggle';
    function label() {
        var en = document.documentElement.lang === 'en';
        btn.textContent = en ? (playing ? 'Pause' : 'Play') : (playing ? 'Durdur' : 'Oynat');
        btn.setAttribute('aria-label', en ? (playing ? 'Pause the animation' : 'Play the animation') : (playing ? 'Ana ekrandaki hareketi durdur' : 'Ana ekrandaki hareketi oynat'));
    }
    btn.addEventListener('click', function () { playing = !playing; if (playing) still = false; label(); run(); });
    label();
    canvas.insertAdjacentElement('afterend', btn);

    function resize() { measure(); if (W) draw(); }
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize', resize);
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (e) { visible = e[e.length - 1].isIntersecting; run(); }).observe(hero);
    }
    document.addEventListener('visibilitychange', run);
    function recolor() { readColors(); draw(); }
    new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (window.matchMedia) {
        var dark = window.matchMedia('(prefers-color-scheme: dark)');
        if (dark.addEventListener) dark.addEventListener('change', recolor);
    }

    measure();
    strip.x = W;
    if (still) { strip.x = 0; dots.forEach(function (d) { d.k = 1; }); } // hareket istenmiyorsa tane kurulmuş durur
    draw();
    run();
})();
