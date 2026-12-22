// Ortak site betiği: tema, menü, etkin bölüm, atıf kopyalama, tarih
(function () {
    'use strict';

    var root = document.documentElement;
    root.classList.add('js');

    var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    // Arayüz metinleri sayfanın diline göre
    var EN = root.lang === 'en';
    var THEME_COLORS = { light: '#F6F9FA', dark: '#0A1530' };

    // Kayıtlı tema tercihi, ilk boyamadan önce <head> içindeki küçük betikle uygulanır
    function currentTheme() {
        var t = root.getAttribute('data-theme');
        if (t) return t;
        return darkQuery && darkQuery.matches ? 'dark' : 'light';
    }

    function syncThemeUi() {
        var dark = currentTheme() === 'dark';
        var btn = document.querySelector('.theme-toggle');
        if (btn) {
            btn.setAttribute('aria-pressed', String(dark));
            btn.setAttribute('aria-label', EN ? (dark ? 'Switch to light theme' : 'Switch to dark theme') : (dark ? 'Açık temaya geç' : 'Koyu temaya geç'));
        }
        // Tarayıcı çubuğu rengi: kullanıcı seçim yaptıysa iki meta da aynı rengi alır
        if (root.hasAttribute('data-theme')) {
            var color = THEME_COLORS[currentTheme()];
            document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) {
                m.setAttribute('content', color);
            });
        }
    }

    function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text).then(
                function () { return true; },
                function () { return fallbackCopy(text); }
            );
        }
        return Promise.resolve(fallbackCopy(text));
    }

    function fallbackCopy(text) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'absolute';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        return ok;
    }

    // Kopyalama başarısızsa künyeyi seçilebilir biçimde gösterir
    function showCitation(btn, text) {
        var host = btn.closest('.pub') || btn.parentNode;
        var box = host.querySelector('.cite-text');
        if (!box) {
            box = document.createElement('p');
            box.className = 'cite-text';
            host.appendChild(box);
        }
        box.textContent = text;
        var range = document.createRange();
        range.selectNodeContents(box);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
    }

    document.addEventListener('DOMContentLoaded', function () {
        // Yıl ve Hicrî/Milâdî çift tarih
        var now = new Date();
        var year = document.getElementById('current-year');
        if (year) year.textContent = now.getFullYear();
        document.querySelectorAll('[data-dual-year]').forEach(function (el) {
            try {
                var parts = new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura-nu-latn', { year: 'numeric' }).formatToParts(now);
                var h = parts.filter(function (p) { return p.type === 'year'; })[0];
                el.textContent = (h ? h.value + '/' : '') + now.getFullYear();
            } catch (e) {
                el.textContent = now.getFullYear();
            }
        });

        // Tema düğmesi
        syncThemeUi();
        var themeBtn = document.querySelector('.theme-toggle');
        if (themeBtn) {
            themeBtn.addEventListener('click', function () {
                var next = currentTheme() === 'dark' ? 'light' : 'dark';
                root.setAttribute('data-theme', next);
                try { localStorage.setItem('theme', next); } catch (e) { /* yoksay */ }
                syncThemeUi();
            });
        }
        if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', syncThemeUi);

        // Mobil menü
        var menuBtn = document.querySelector('.menu-toggle');
        var navLinks = document.querySelector('.nav-links');
        // Açık menüde arka plan klavyeye kapanır, odak ilk bağlantıya gider
        var behind = document.querySelectorAll('main, .colophon');
        function setMenu(open) {
            if (!menuBtn || !navLinks) return;
            navLinks.classList.toggle('open', open);
            menuBtn.setAttribute('aria-expanded', String(open));
            document.body.classList.toggle('menu-open', open);
            behind.forEach(function (el) { el.inert = open; });
            if (open) {
                var first = navLinks.querySelector('a');
                if (first) first.focus();
            }
        }
        if (menuBtn && navLinks) {
            menuBtn.addEventListener('click', function () {
                setMenu(!navLinks.classList.contains('open'));
            });
            navLinks.querySelectorAll('a').forEach(function (a) {
                a.addEventListener('click', function () { setMenu(false); });
            });
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape' && navLinks.classList.contains('open')) {
                    setMenu(false);
                    menuBtn.focus();
                }
            });
            // Pencere masaüstü genişliğine büyürse açık menü kapanır
            var wide = window.matchMedia ? window.matchMedia('(min-width: 961px)') : null;
            if (wide && wide.addEventListener) {
                wide.addEventListener('change', function (e) { if (e.matches) setMenu(false); });
            }
        }

        // Menüde etkin bölüm
        var sectionLinks = document.querySelectorAll('.nav-links a[href^="#"]');
        if (sectionLinks.length && 'IntersectionObserver' in window) {
            var byId = {};
            sectionLinks.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
            var spy = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (!entry.isIntersecting) return;
                    sectionLinks.forEach(function (a) { a.classList.remove('active'); });
                    var link = byId[entry.target.id];
                    if (link) link.classList.add('active');
                });
            }, { rootMargin: '-45% 0px -50% 0px' });
            Object.keys(byId).forEach(function (id) {
                var s = document.getElementById(id);
                if (s) spy.observe(s);
            });
        }

        // Atıf kopyalama: gerçek sonucu bildirir
        document.querySelectorAll('[data-cite]').forEach(function (btn) {
            var label = btn.querySelector('span') || btn;
            var original = label.textContent;
            var timer;
            btn.addEventListener('click', function () {
                var text = btn.getAttribute('data-cite');
                copyText(text).then(function (ok) {
                    label.textContent = EN ? (ok ? 'Copied' : 'Could not copy: citation below') : (ok ? 'Kopyalandı' : 'Kopyalanamadı: künye aşağıda');
                    btn.classList.add('is-done');
                    if (!ok) showCitation(btn, text);
                    clearTimeout(timer);
                    timer = setTimeout(function () {
                        label.textContent = original;
                        btn.classList.remove('is-done');
                    }, ok ? 2000 : 4000);
                });
            });
        });
    });
})();
