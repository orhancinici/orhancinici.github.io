// Ana ekran: bir hadisin noktalarından kar tanesine.
// Sayfadaki noktalar rastgele değildir: Sahîh-i Buhârî'nin ilk hadisinin (isnad ve
// metin, altı satır) harf noktalarıdır, 139 tane. Metin sağdan sola okunur; okunan
// yerde harfler bir an görünür, noktalar kızarıp kopar ve ortadaki kırmızı noktadan
// büyüyen altı kollu tanede yerini alır. Tanede her nokta bir öncekine bağlıdır;
// kırmızı iz bu zinciri merkezden uca (fareyle: üstünde durulan noktadan merkeze) izler.
// Her çevrimde başka bir tane büyür.
(function () {
    'use strict';

    var canvas = document.querySelector('.field');
    if (!canvas || !canvas.getContext) return;
    var hero = canvas.closest('.hero');
    var ctx = canvas.getContext('2d');

    /* Noktaların yerleri: 2140×1200 birimlik sayfada, satır satır, okuma sırasıyla x, y */
    var PAGE_W = 2140, PAGE_H = 1200, ROWS = [
        [2000,83,1993,72,1990,85,1976,95,1819,136,1808,139,1718,159,1707,162,1588,142,1366,141,1332,80,1216,79,1178,142,1163,138,1152,141,1073,66,1062,69,824,83,817,72,814,85,800,95,665,66,635,137,624,139,563,70,494,66,483,69,245,83,238,72,235,85,221,95,150,134,139,137,92,163,81,166],
        [2111,341,2077,280,1903,336,1892,339,1697,281,1518,360,1507,362,1421,266,1410,269,1212,280,1182,343,1120,261,1107,360,1096,363,851,341,817,280,704,335,590,352,579,355,451,286,440,289,429,336,418,339,347,374,337,376,228,281],
        [2048,464,2038,466,1958,469,1947,471,1901,541,1867,480,1753,466,1742,469,1498,536,1487,539,1464,484,1457,473,1454,486,1448,573,1437,575,1375,541,1364,544,1345,464,1335,466,1053,479,1042,482,830,541,796,480,698,481,528,544,371,476,326,572,315,575,70,482],
        [1897,682,1872,743,1769,666,1758,669,1478,680,1467,682,605,736,594,739,305,741,294,744,276,663,265,666,66,666],
        [1836,942,1775,882,1758,936,1747,939,1675,879,1664,882,1508,866,948,881,778,854,728,894,572,885,527,880,517,882,405,937,342,884,332,886,74,885,58,935,47,937],
        [2117,1142,2106,1144,2023,1139,2012,1142,1992,1144,1550,1069,1539,1072,1485,1143,1474,1145,1464,1095,1219,1069,1140,1134,1071,1083,1060,1086,680,1135,547,1136,536,1139]
    ];
    // Son satır kısadır; okuma orada biter
    var READ_END = (ROWS.length - 1 + (PAGE_W - 440) / PAGE_W) / ROWS.length;

    /* Bir çevrim (sn) */
    var READ_AT = 1.7, READ = 5.4;           // okumanın başı ve süresi
    var GROW = READ + 2.8;                   // büyüme okumayla başlar, uçları sonra kırağılanır
    var WHOLE = READ_AT + GROW + 1;          // tane tamam
    var GUST = WHOLE + 9.5;                  // bu kadar durur, sonra rüzgâr alır
    var CYCLE = GUST + 1.7;

    var FREE = 0, PAGE = 1, ICE = 2, GONE = 3;
    var TONES = 12, HEATS = 6, ALPHAS = 8, FOCAL = 1300;

    var W = 0, H = 0, dpr = 1, box = null, cx = 0, cy = 0, L = 0, scale = 1, textEdge = 0;
    var pool = [], snow = [], flake = [], plan = [];
    var t = 0, clock = 0, seed = Math.floor(Math.random() * 1e6), spin = 0;
    var tilt = { x: 0, y: 0 }, formed = 0;
    var pointer = null, trace = null, nextTrace = 0;

    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function smooth(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }
    function mix(a, b, k) { return a + (b - a) * k; }
    function rng(s) {
        return function () {
            s = (s + 0x6D2B79F5) | 0;
            var q = Math.imul(s ^ (s >>> 15), 1 | s);
            q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q;
            return ((q ^ (q >>> 14)) >>> 0) / 4294967296;
        };
    }

    /* Kar tanesi: önce bir kol ağaç olarak kurulur, sonra altı yöne çoğaltılır.
       Her noktanın bir önceki noktası (up) ve merkeze yol uzunluğu (g) vardır */
    function grow(L, r) {
        var s = Math.max(L * .05, 7.2), arm = [];
        function put(x, y, a, size, up, extra) {
            arm.push({ x: x, y: y, a: a, r: s * .56 * size, up: up, g: (up < 0 ? 0 : arm[up].g) + extra, leaf: true });
            if (up >= 0) arm[up].leaf = false;
            return arm.length - 1;
        }
        function line(up, a, len, gap, from, to, cost) {
            var ids = [], n = Math.floor(len / gap), x = arm[up].x, y = arm[up].y;
            for (var i = 1; i <= n; i++) {
                up = put(x + Math.cos(a) * gap * i, y + Math.sin(a) * gap * i, a, mix(from, to, i / n), up, gap * cost);
                ids.push(up);
            }
            return ids;
        }
        var plate = 2 + Math.floor(r() * 3), every = r() < .5 ? 2 : 3;
        var reach = .62 + r() * .3, tail = .62 + r() * .4, beat = .42 + r() * .3, sprig = .3 + r() * .25;
        put(s * 1.25, 0, 0, 1.05, -1, s);
        var spine = [0].concat(line(0, 0, L - s * 1.25, s, 1.1, .6, 1));

        // Göbek: kolların arasını dolduran altıgen halkalar
        for (var j = 1; j <= plate; j++) {
            var R = arm[spine[j]].x, prev = spine[j];
            for (var e = 1; e <= j; e++) {
                var k = e / (j + 1);
                prev = put(R * (1 - k * .5), R * k * Math.sqrt(3) / 2, Math.PI * 2 / 3, .62, prev, s * .8);
            }
            arm[prev].shut = spine[j];       // halka komşu kolda kapanır
        }
        // Dallar: uçları altıgenin içinde kalır, komşu kola değmez
        for (var i = plate + 2, m = 0; i < spine.length - 1; i += every, m++) {
            var x = arm[spine[i]].x, len = Math.min(x * reach, (L - x) * tail) * (m % 2 ? beat + .2 : 1);
            [1, -1].forEach(function (side) {
                var ids = line(spine[i], side * Math.PI / 3, len, s * .84, .82, .5, 1.12);
                for (var q = 1; q < ids.length - 1; q += 2) {
                    var left = (ids.length - 1 - q) * s * .84;
                    line(ids[q], 0, left * sprig + s * .7, s * .66, .56, .4, 1.25);
                    if (len > L * .3) line(ids[q], side * 2 * Math.PI / 3, left * sprig * .8 + s * .3, s * .66, .56, .4, 1.25);
                }
            });
        }

        var all = [{ x: 0, y: 0, z: 0, a: Math.PI / 4, r: s * .62, f: .92, up: -1, g: 0, rest: 0, core: true }], n = arm.length, far = 0;
        for (var c = 0; c < 6; c++) {
            var th = c * Math.PI / 3 - Math.PI / 2, co = Math.cos(th), si = Math.sin(th);
            arm.forEach(function (p) {
                var d = Math.hypot(p.x, p.y) / L;
                far = Math.max(far, p.g);
                all.push({
                    x: p.x * co - p.y * si, y: p.x * si + p.y * co, z: L * .13 * d * d + (r() - .5) * s * .5,
                    a: p.a + th, r: p.r, f: .52, up: p.up < 0 ? 0 : 1 + c * n + p.up, g: p.g,
                    shut: p.shut === undefined ? -1 : 1 + (c + 1) % 6 * n + p.shut,
                    rest: (r() - .5) * .95, leaf: p.leaf     // rest: her yüz ışığı biraz başka açıyla alır
                });
            });
        }
        all.forEach(function (p) { p.g /= far; p.hot = 0; p.dot = null; });
        return all;
    }

    /* Parçacıklar */
    function take() {
        var p = null;
        for (var i = 0; i < pool.length && !p; i++) if (pool[i].mode === FREE) p = pool[i];
        if (!p) { p = {}; pool.push(p); }
        p.x = p.y = p.z = p.vx = p.vy = p.vz = 0;
        p.a = Math.random() * 3; p.turn = Math.random() * 6;
        p.whirl = (Math.random() < .5 ? -1 : 1) * (2 + Math.random() * 4);
        p.bend = (Math.random() - .5) * 1.7;
        p.r = 2; p.f = .9; p.vis = p.heat = p.lock = p.age = p.wait = 0;
        p.mode = PAGE; p.slot = null;
        return p;
    }

    /* Yeni çevrim: noktalar sayfaya iner; hangi noktanın tanede nereye gideceği baştan bellidir */
    function begin() {
        t = 0; seed++; trace = null;
        var r = rng(seed * 7919), j = 0;
        flake = grow(L, r);
        var byPath = flake.map(function (_, i) { return i; }).sort(function (a, b) { return flake[a].g - flake[b].g; });
        plan = byPath.map(function (id, i) {
            return { id: id, at: READ_AT + .12 + (.6 * flake[id].g + .4 * i / byPath.length) * GROW, from: null };
        });
        ROWS.forEach(function (row, i) {
            for (var q = 0; q < row.length; q += 2) {
                var p = take(), rho = (i + 1 - row[q] / PAGE_W) / ROWS.length / READ_END, at = READ_AT + rho * READ;
                p.hx = (row[q] - PAGE_W / 2) * scale; p.hy = (row[q + 1] - PAGE_H / 2) * scale;
                p.wait = rho * .5 + r() * .25;
                p.x = p.hx + 30 + r() * 60; p.y = p.hy - 90 - r() * 150; p.z = (r() - .3) * 260;
                p.size = Math.max(1.75, 9.4 * scale);
                // Okunma anına en yakın boş yer
                while (j < plan.length - 1 && plan[j].at < at) j++;
                var k = j;
                while (k < plan.length && plan[k].from) k++;
                if (k === plan.length) { k--; while (k > 0 && plan[k].from) k--; }
                plan[k].from = p; plan[k].lift = at;
            }
        });
        plan.forEach(function (s) { if (s.from) s.at = s.lift; });
        plan.sort(function (a, b) { return a.at - b.at; });
    }

    // Yerleşme: sayfadan kopan nokta ya da tanenin çevresindeki havadan gelen kırağı
    function settle(job) {
        var s = flake[job.id], p = job.from;
        if (!p) {
            p = take();
            var d = Math.hypot(s.x, s.y) || 1, out = 26 + Math.random() * 74, side = (Math.random() - .5) * 90;
            p.x = s.x + (s.x * out - s.y * side) / d; p.y = s.y + (s.y * out + s.x * side) / d; p.z = (Math.random() - .5) * 220;
            p.r = s.r * .5;
        } else {
            p.heat = 1; p.vy -= 50; p.vz += 120;
        }
        p.wait = 0; p.mode = ICE; p.slot = s; p.age = 0; s.dot = p;
    }

    // Bekleme yok: tane kurulmuş hâliyle gelir
    function complete() {
        begin();
        plan.forEach(function (job) {
            settle(job);
            var s = flake[job.id], p = s.dot;
            p.x = s.x; p.y = s.y; p.z = s.z; p.vx = p.vy = p.vz = 0;
            p.a = s.a; p.turn = s.rest; p.r = s.r; p.f = s.f;
            p.vis = p.lock = 1; p.age = 9; p.heat = 0;
        });
        plan = [];
        t = WHOLE; formed = 1; spin = 0; tilt.x = .2; tilt.y = -.26;
    }

    // Fondaki seyrek kar
    function weather() {
        var n = Math.round(clamp(W * H / 9500, 26, 96));
        snow = [];
        for (var i = 0; i < n; i++) {
            var k = Math.pow(Math.random(), 1.6);
            snow.push({
                x: Math.random() * W, y: Math.random() * H, k: k, r: mix(1.1, 3.3, k), fall: mix(9, 34, k), vx: 0,
                a: Math.random() * 3, turn: Math.random() * 6, whirl: mix(.5, 1.6, Math.random()), ph: Math.random() * 6
            });
        }
    }

    function measure() {
        var c = canvas.getBoundingClientRect(), b = room.getBoundingClientRect();
        if (!c.width || !b.width) return false;
        if (box && Math.abs(c.width - W) + Math.abs(c.height - H) + Math.abs(b.width - box.w) + Math.abs(b.height - box.h) < 1) return false;
        dpr = Math.min(2, window.devicePixelRatio || 1);
        W = c.width; H = c.height;
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        box = { x: b.left - c.left, y: b.top - c.top, w: b.width, h: b.height };
        cx = box.x + box.w / 2; cy = box.y + box.h / 2;
        textEdge = box.x > 40 ? box.x : 0;
        L = Math.min(box.w * .42, box.h * .455);
        scale = Math.min(box.w * .95 / PAGE_W, box.h * .8 / PAGE_H);
        weather(); readColors();
        return true;
    }

    /* Renkler: ton × kızarma tablosu */
    var LETTERS = .46, table = [], lineColor = '', hotColor = '', letterColor = '';
    function readColors() {
        var cs = getComputedStyle(canvas), probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        function rgb(name) {
            probe.fillStyle = cs.getPropertyValue(name).trim(); probe.fillRect(0, 0, 1, 1);
            return probe.getImageData(0, 0, 1, 1).data;
        }
        function css(c) { return 'rgb(' + [c[0], c[1], c[2]].map(Math.round).join() + ')'; }
        function blend(a, b, k) { return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]; }
        var a = rgb('--ice-1'), b = rgb('--ice-2'), c = rgb('--ice-3'), red = rgb('--c-band');
        table = [];
        for (var h = 0; h < HEATS; h++) for (var i = 0; i < TONES; i++) {
            var k = i / (TONES - 1);
            table.push(css(blend(k < .7 ? blend(a, b, k / .7) : blend(b, c, (k - .7) / .3), red, h / (HEATS - 1))));
        }
        lineColor = css(b); hotColor = css(red);
        letterColor = cs.getPropertyValue('--fg').trim();
        tint();
    }

    /* Harfler: noktaları silinmiş metin; yalnız okunan yerde, okundukça görünüp söner */
    var letters = new Image(), inked = null, veil = null;
    function tint() {
        if (!letters.naturalWidth || !W) return;
        inked = document.createElement('canvas'); veil = document.createElement('canvas');
        inked.width = veil.width = Math.round(PAGE_W * scale * dpr);
        inked.height = veil.height = Math.round(PAGE_H * scale * dpr);
        var x = inked.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.drawImage(letters, 0, 0, inked.width, inked.height);
        x.globalCompositeOperation = 'source-in';
        x.fillStyle = letterColor; x.fillRect(0, 0, inked.width, inked.height);
    }
    letters.onload = tint;
    letters.src = new URL('../img/hadis-harfler.png', document.currentScript.src).href;

    function drawLetters() {
        var head = (t - READ_AT) / READ * READ_END;
        if (!inked || head < -.03 || head > 1.3) return;
        var x = veil.getContext('2d'), w = veil.width, h = veil.height, n = ROWS.length;
        x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h);
        for (var i = 0; i < n; i++) {
            var g = x.createLinearGradient(w, 0, 0, 0);
            for (var q = 0; q <= 16; q++) {
                var since = head - (i + q / 16) / n;
                g.addColorStop(q / 16, 'rgba(0,0,0,' + (LETTERS * (since < 0 ? smooth(1 + since / .03) : 1 - smooth(since / .27))).toFixed(3) + ')');
            }
            x.fillStyle = g; x.fillRect(0, Math.round(h * i / n), w, Math.round(h * (i + 1) / n) - Math.round(h * i / n));
        }
        x.globalCompositeOperation = 'source-in'; x.drawImage(inked, 0, 0);
        ctx.drawImage(veil, cx - PAGE_W * scale / 2, cy - PAGE_H * scale / 2, PAGE_W * scale, PAGE_H * scale);
    }

    /* Kırmızı iz */
    function chain(id) { var out = []; while (id >= 0) { out.push(id); id = flake[id].up; } return out; }
    function follows(dt, whole) {
        flake.forEach(function (s) { if (s.hot) s.hot = s.hot < .01 ? 0 : s.hot * Math.exp(-dt * 2.6); });
        if (!whole) { trace = null; nextTrace = clock + .4; return; }
        if (pointer) {
            var near = -1, best = 34 * 34;
            flake.forEach(function (s, i) {
                if (!s.dot || s.sx === undefined) return;
                var dx = s.sx - pointer.x, dy = s.sy - pointer.y, d = dx * dx + dy * dy;
                if (d < best) { best = d; near = i; }
            });
            if (near < 0) trace = null;
            else if (!trace || trace.id !== near) trace = { id: near, ids: chain(near), at: clock, gap: .018, hold: true };
            nextTrace = clock + 1.6;
        } else if (clock > nextTrace) {
            var tips = [];
            flake.forEach(function (s, i) { if (s.leaf && s.g > .55) tips.push(i); });
            var id = tips[Math.floor(Math.random() * tips.length)];
            trace = { id: id, ids: chain(id).reverse(), at: clock, gap: .055 };
            nextTrace = clock + trace.ids.length * trace.gap + 1.7;
        }
        if (!trace) return;
        var lit = (clock - trace.at) / trace.gap;
        trace.ids.forEach(function (i, n) { if (n <= lit && (trace.hold || lit - n < 9)) flake[i].hot = 1; });
    }

    /* Hareket */
    function step(dt) {
        t += dt; clock += dt;
        if (t >= CYCLE) begin();
        while (plan.length && plan[0].at <= t) settle(plan.shift());

        var blowing = t >= GUST, whole = t >= WHOLE && !blowing;
        formed += ((t > READ_AT + 1 && !blowing ? 1 : 0) - formed) * (1 - Math.exp(-dt * .9));
        spin += dt * .03;

        // Tane ağır ağır salınır; fare varsa ona doğru eğilir
        var tx = .2 + .2 * Math.sin(clock * .37), ty = .34 * Math.sin(clock * .27 - .9);
        if (pointer) { tx = -clamp((pointer.y - cy) / L, -1.2, 1.2) * .42; ty = clamp((pointer.x - cx) / L, -1.2, 1.2) * .5; }
        var ease = 1 - Math.exp(-dt * (pointer ? 3.2 : 1.1));
        tilt.x += (tx * formed - tilt.x) * ease; tilt.y += (ty * formed - tilt.y) * ease;

        follows(dt, whole);

        var co = Math.cos(spin), si = Math.sin(spin), i, p;
        for (i = 0; i < pool.length; i++) {
            p = pool[i];
            if (p.mode === FREE) continue;
            if (p.wait > 0) { p.wait -= dt; continue; }
            p.age += dt;
            if (p.mode === GONE) {
                p.vx += (-330 + 150 * Math.sin(p.y * .013 + clock * 2 + p.whirl) - p.vx * .9) * dt;
                p.vy += (70 + 170 * Math.cos(p.x * .011 + clock * 1.6 + p.whirl * 2) - p.vy * .9) * dt;
                p.vz += (90 * p.bend - p.vz * .5) * dt;
                p.turn += p.whirl * dt; p.a += p.whirl * .3 * dt;
                p.vis -= dt * .72; p.heat *= Math.exp(-dt * 2);
                if (p.vis <= 0) p.mode = FREE;
            } else {
                hold(p, dt, co, si, whole);
                if (blowing && p.slot && t > GUST + .75 * (.5 - p.x / L / 2) + Math.abs(p.bend) * .3) {
                    p.slot.dot = null; p.slot = null; p.mode = GONE; p.vx -= 40; p.vis = 1;
                }
            }
            p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        }

        var gust = blowing ? -150 * Math.sin((t - GUST) / (CYCLE - GUST) * Math.PI) : 0;
        for (i = 0; i < snow.length; i++) {
            p = snow[i];
            p.vx += (gust * (.4 + p.k) - p.vx) * Math.min(1, dt * 2.5);
            p.x += (p.vx + Math.sin(clock * .5 + p.ph) * 7 * (.4 + p.k)) * dt;
            p.y += p.fall * dt; p.turn += p.whirl * dt; p.a += p.whirl * .2 * dt;
            if (p.y > H + 6) { p.y = -6; p.x = Math.random() * W; }
            if (p.x < -6) p.x += W + 12; else if (p.x > W + 6) p.x -= W + 12;
        }
    }

    // Yaylı çekim: noktayı sayfadaki ya da tanedeki yerine götürür ve orada tutar
    function hold(p, dt, co, si, whole) {
        var s = p.slot, gx, gy, gz = 0, ga, gt, k, damp, d;
        if (!s) {
            gx = p.hx; gy = p.hy; ga = .22; gt = 0; k = 26; damp = 2 * Math.sqrt(k) * .86;
            d = Math.hypot(gx - p.x, gy - p.y);
            p.r = p.size; p.f = .92;
            p.vis += (.62 - p.vis) * (1 - Math.exp(-dt * 3.4));
        } else {
            gx = s.x * co - s.y * si; gy = s.x * si + s.y * co; gz = s.z; ga = s.a + spin; gt = s.rest;
            if (pointer && whole) { // farenin altındaki kesim öne kabarır
                d = Math.hypot(s.sx - pointer.x, s.sy - pointer.y) / (L * .3);
                gz += Math.exp(-d * d) * L * .22;
            }
            d = Math.hypot(gx - p.x, gy - p.y);
            k = mix(9, 85, smooth(p.age / 1.25)); damp = 2 * Math.sqrt(k) * .74;
            // Düz çizgide değil, kıvrılarak gelir
            var curl = p.bend * k * (1 - smooth(p.age / 1.1)) * dt;
            p.vx -= (gy - p.y) * curl; p.vy += (gx - p.x) * curl;
            p.vis += (1 - p.vis) * (1 - Math.exp(-dt * 3.2));
            p.lock += ((d < 5 && p.age > .5 ? 1 : 0) - p.lock) * (1 - Math.exp(-dt * 5));
            if (p.lock > .5) p.heat *= Math.exp(-dt * 1.5);
            var grow = 1 - Math.exp(-dt * (p.age > .35 ? 4 : .8));
            p.r += (s.r - p.r) * grow; p.f += (s.f - p.f) * grow;
        }
        p.vx += ((gx - p.x) * k - p.vx * damp) * dt;
        p.vy += ((gy - p.y) * k - p.vy * damp) * dt;
        p.vz += ((gz - p.z) * k - p.vz * damp) * dt;
        // Uçarken takla atar, yaklaşınca yerine oturur
        var loose = smooth(d / 70), sit = (1 - loose) * (1 - Math.exp(-dt * 7));
        p.turn += p.whirl * loose * dt; p.a += p.whirl * .25 * loose * dt;
        ga -= p.a; gt -= p.turn;
        p.a += (ga - Math.PI * Math.round(ga / Math.PI)) * sit;
        p.turn += (gt - Math.PI * Math.round(gt / Math.PI)) * sit;
    }

    /* Çizim. Nokta, uzayda duran ince bir eşkenar dörtgendir; ışığa göre tonlanır.
       Aynı renkteki dörtgenler tek yolda toplanır */
    var buckets = [], sx, kx, sy, ky, light, half;
    function unit(x, y, z) { var m = Math.hypot(x, y, z); return [x / m, y / m, z / m]; }

    function tile(p, r, heat) {
        var s = p.slot;
        // Konum
        var y1 = p.y * kx - p.z * sx, z1 = p.y * sx + p.z * kx, x2 = p.x * ky + z1 * sy, z2 = z1 * ky - p.x * sy;
        var q = FOCAL / (FOCAL - z2), X = cx + x2 * q, Y = cy + y1 * q;
        if (s) { s.sx = X; s.sy = Y; }
        // Uzun eksen (u), kısa eksen (w), yüzün normali (m)
        var ca = Math.cos(p.a), sa = Math.sin(p.a), ct = Math.cos(p.turn), st = Math.sin(p.turn);
        var ux = ca * ky + sa * sx * sy, uy = sa * kx;
        var wx = -sa * ct * ky + (ca * ct * sx + st * kx) * sy, wy = ca * ct * kx - st * sx;
        var nz = -ca * st * sx + ct * kx;
        var mx = sa * st * ky + nz * sy, my = -ca * st * kx - ct * sx, mz = nz * ky - sa * st * sy;
        var lit = Math.abs(mx * light[0] + my * light[1] + mz * light[2]);
        var glint = Math.abs(mx * half[0] + my * half[1] + mz * half[2]);
        r *= q;
        push(X, Y, ux * r, uy * r, wx * r * p.f, wy * r * p.f, clamp((lit - .45) * 1.15, 0, .66) + Math.pow(glint, 60) * .5, p.vis, heat);
    }
    function push(X, Y, ux, uy, wx, wy, tone, alpha, heat) {
        var al = Math.round(clamp(alpha, 0, 1) * ALPHAS);
        if (!al) return;
        var key = (al * HEATS + Math.round(clamp(heat, 0, 1) * (HEATS - 1))) * TONES + Math.round(clamp(tone, 0, 1) * (TONES - 1));
        var b = buckets[key] || (buckets[key] = { n: 0, v: [] }), v = b.v, n = b.n;
        v[n] = X + ux; v[n + 1] = Y + uy; v[n + 2] = X + wx; v[n + 3] = Y + wy;
        v[n + 4] = X - ux; v[n + 5] = Y - uy; v[n + 6] = X - wx; v[n + 7] = Y - wy;
        b.n = n + 8;
    }
    function flush() {
        buckets.forEach(function (b, key) {
            if (!b.n) return;
            ctx.globalAlpha = Math.floor(key / (HEATS * TONES)) / ALPHAS;
            ctx.fillStyle = table[key % (HEATS * TONES)];
            ctx.beginPath();
            for (var i = 0, v = b.v; i < b.n; i += 8) {
                ctx.moveTo(v[i], v[i + 1]); ctx.lineTo(v[i + 2], v[i + 3]);
                ctx.lineTo(v[i + 4], v[i + 5]); ctx.lineTo(v[i + 6], v[i + 7]); ctx.closePath();
            }
            ctx.fill(); b.n = 0;
        });
        ctx.globalAlpha = 1;
    }

    function draw() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        light = unit(.75 * Math.sin(clock * .55), -.45 + .3 * Math.cos(clock * .4), .8);
        half = unit(light[0], light[1], light[2] + 1);

        // Fondaki kar üst ve alt kenarda, bir de yazının ardında seyrelir
        if (!still) {
            snow.forEach(function (p) {
                var al = mix(.16, .42, p.k) * smooth(p.y / 50) * smooth((H - p.y) / 110) * (p.x < textEdge ? .55 : 1);
                var ca = Math.cos(p.a) * p.r, sa = Math.sin(p.a) * p.r, ct = Math.cos(p.turn) * .8;
                push(p.x, p.y, ca, sa, -sa * ct, ca * ct, .7, al, 0);
            });
            flush();
        }
        drawLetters();

        sx = Math.sin(tilt.x); kx = Math.cos(tilt.x); sy = Math.sin(tilt.y); ky = Math.cos(tilt.y);
        pool.forEach(function (p) {
            if (p.mode === FREE || p.wait > 0) return;
            var s = p.slot;
            tile(p, s ? p.r * (1 + .22 * s.hot) : p.r, s ? (s.core ? 1 : Math.max(p.heat, s.hot)) : p.heat);
        });

        // Bağlar: her nokta bir öncekine
        var soft = new Path2D(), hot = new Path2D();
        function tie(s, u, path) {
            if (!u || !s.dot || !u.dot || s.dot.lock < .5 || u.dot.lock < .5) return;
            path.moveTo(u.sx, u.sy); path.lineTo(s.sx, s.sy);
        }
        flake.forEach(function (s) {
            var u = flake[s.up];
            tie(s, u, u && s.hot > .25 && u.hot > .25 ? hot : soft);
            if (s.shut >= 0) tie(s, flake[s.shut], soft);
        });
        ctx.lineWidth = .8; ctx.strokeStyle = lineColor; ctx.globalAlpha = .5; ctx.stroke(soft);
        ctx.lineWidth = 1.3; ctx.strokeStyle = hotColor; ctx.globalAlpha = 1; ctx.stroke(hot);
        flush();
    }

    /* Zaman yalnız alan ekrandayken ilerler */
    var last = 0, raf = 0, visible = true;
    var still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var playing = !still;

    function tick(now) {
        raf = 0;
        if (last) {
            var dt = Math.min(.05, (now - last) / 1000), n = dt > .02 ? 3 : 1;
            for (var i = 0; i < n; i++) step(dt / n);
        }
        last = now;
        draw();
        run();
    }
    function run() {
        if (W && visible && !document.hidden && playing) { if (!raf) raf = requestAnimationFrame(tick); }
        else { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }
    }

    // Tanenin yeri: ızgarada boş bir kutu. Tıklanınca tane dağılır, yenisi büyür
    var room = document.createElement('div');
    room.className = 'field-room';
    room.addEventListener('click', function () { if (playing && t >= WHOLE && t < GUST) t = GUST; });
    canvas.insertAdjacentElement('afterend', room);

    // Fare taneyi eğer ve üstünde durduğu noktanın zincirini gösterir
    function leave() { pointer = null; if (trace && trace.hold) trace = null; }
    hero.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var c = canvas.getBoundingClientRect(), x = e.clientX - c.left, y = e.clientY - c.top;
        if (Math.hypot(x - cx, y - cy) < L * 1.35) pointer = { x: x, y: y }; else leave();
    });
    hero.addEventListener('pointerleave', leave);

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
    room.insertAdjacentElement('afterend', btn);

    // Boyut değişince kurulmuş tane kurulmuş kalır, yarım kalan baştan başlar
    function resize() {
        var grown = W ? t > READ_AT + READ * .6 || !playing : still;
        if (!measure()) return;
        pool.forEach(function (p) { p.mode = FREE; });
        if (grown) complete(); else begin();
        draw(); run();
    }
    resize();
    if ('ResizeObserver' in window) { var ro = new ResizeObserver(resize); ro.observe(canvas); ro.observe(room); }
    else window.addEventListener('resize', resize);
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (e) { visible = e[e.length - 1].isIntersecting; run(); }).observe(hero);
    }
    document.addEventListener('visibilitychange', run);
    function recolor() { if (W) { readColors(); draw(); } }
    new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (window.matchMedia) {
        var dark = window.matchMedia('(prefers-color-scheme: dark)');
        if (dark.addEventListener) dark.addEventListener('change', recolor);
    }
})();
