(function () {
  var mqNarrow = window.matchMedia('(max-width: 860px)');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasIO = 'IntersectionObserver' in window;

  // Sample sites render at a desktop width (or a phone width on small screens) and are scaled down to fit their box.
  // On tablets the box is wider than a phone, so render at the box width instead of blowing a phone layout up.
  function virtualWidth(box) { return mqNarrow.matches ? Math.max(420, box.clientWidth) : 1280; }
  function fit(box, frame, h) {
    var vw = virtualWidth(box);
    box._vw = vw;
    var s = box.clientWidth / vw;
    frame.style.transition = 'none';
    frame.style.width = vw + 'px';
    frame.style.height = (h || Math.ceil(box.clientHeight / s)) + 'px';
    frame.style.transform = 'scale(' + s + ')';
    frame._s = s;
    void frame.offsetWidth;
    frame.style.transition = '';
  }

  /* ---------- before / after compare ---------- */
  var cmp = document.getElementById('compare');
  if (cmp) {
    var view = cmp.querySelector('.cmp-view');
    var frames = [].slice.call(view.querySelectorAll('.cmp-frame'));
    var range = cmp.querySelector('.cmp-range');
    var touched = false;

    var set = function (p) {
      p = Math.max(0, Math.min(100, p));
      cmp.style.setProperty('--pos', p + '%');
      range.value = Math.round(p);
    };
    var fromX = function (x) { var r = view.getBoundingClientRect(); set((x - r.left) / r.width * 100); };
    var layout = function () { frames.forEach(function (f) { fit(view, f); }); };
    layout();
    window.addEventListener('resize', layout);

    view.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      touched = true;
      cmp.classList.add('drag');
      try { view.setPointerCapture(e.pointerId); } catch (err) {}
      fromX(e.clientX);
    });
    view.addEventListener('pointermove', function (e) { if (cmp.classList.contains('drag')) fromX(e.clientX); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) {
      view.addEventListener(t, function () { cmp.classList.remove('drag'); });
    });
    range.addEventListener('input', function () { touched = true; set(+range.value); });
    range.addEventListener('focus', function () { cmp.classList.add('kbd'); });
    range.addEventListener('blur', function () { cmp.classList.remove('kbd'); });
    // the range input is invisible, so let a click on the knob area hand it keyboard focus
    view.addEventListener('pointerup', function () { range.focus({ preventScroll: true }); cmp.classList.remove('kbd'); });

    // one short sweep the first time the compare comes into view, so people see it moves
    var hint = function () {
      if (touched) return;
      var keys = [[0, 50], [650, 28], [1450, 72], [2100, 50]], t0 = performance.now();
      var ease = function (k) { return k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };
      (function step(now) {
        if (touched) return;
        var t = now - t0;
        if (t >= 2100) { set(50); return; }
        for (var i = 1; i < keys.length; i++) {
          if (t <= keys[i][0]) {
            var a = keys[i - 1], b = keys[i], k = ease((t - a[0]) / (b[0] - a[0]));
            set(a[1] + (b[1] - a[1]) * k);
            break;
          }
        }
        requestAnimationFrame(step);
      })(t0);
    };
    if (!reduce && hasIO) {
      var hio = new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { hio.disconnect(); setTimeout(hint, 450); }
      }, { threshold: 0.6 });
      hio.observe(view);
    }
  }

  /* ---------- the two clickable sites: hover scrolls through the whole page ---------- */
  var thumbs = [].slice.call(document.querySelectorAll('.thumb'));
  thumbs.forEach(function (t) {
    var f = t.querySelector('iframe');
    t._h = 0;
    fit(t, f);
    var card = t.closest('.site-card');
    card.addEventListener('mouseenter', function () { scrollThumb(t, true); });
    card.addEventListener('mouseleave', function () { scrollThumb(t, false); });
  });
  window.addEventListener('resize', function () {
    thumbs.forEach(function (t) {
      if (virtualWidth(t) !== t._vw) t._h = 0; // layout changes at a new width, so ask for the real height again
      fit(t, t.querySelector('iframe'), t._h);
    });
  });
  function scrollThumb(t, on) {
    var f = t.querySelector('iframe'), s = f._s || 1;
    var dist = Math.max(0, (t._h || 0) * s - t.clientHeight);
    var dur = on ? Math.min(16, Math.max(3, dist / 80)) : 0.9;
    f.style.transitionDuration = dur + 's';
    f.style.transitionTimingFunction = on ? 'cubic-bezier(.45,0,.55,1)' : 'cubic-bezier(.4,0,.2,1)';
    f.style.transform = 'translateY(' + (on && !reduce ? -dist : 0) + 'px) scale(' + s + ')';
  }

  /* ---------- full-size viewer ---------- */
  var dlg = document.getElementById('viewer');
  var vf = dlg && dlg.querySelector('.v-frame');
  var notes = dlg && dlg.querySelector('.v-notes input');
  var sendNotes = function () { try { vf.contentWindow.postMessage({ type: 'notes', on: notes.checked }, '*'); } catch (e) {} };

  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.type !== 'size' || !d.h) return;
    thumbs.forEach(function (t) {
      var f = t.querySelector('iframe');
      if (f.contentWindow === e.source && Math.abs(d.h - t._h) > 2) { t._h = d.h; fit(t, f, d.h); }
    });
    if (vf && vf.contentWindow === e.source) sendNotes();
  });

  if (dlg && typeof dlg.showModal === 'function') {
    var seg = [].slice.call(dlg.querySelectorAll('.v-seg button'));
    var vnew = dlg.querySelector('.v-new');
    var show = function (v) {
      seg.forEach(function (b) { var on = b.getAttribute('data-v') === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      vnew.href = 'samples/' + v + '.html';
      vf.src = 'samples/' + v + '.html';
    };
    var open = function (v) {
      show(v);
      if (!dlg.open) { dlg.showModal(); document.body.classList.add('v-open'); }
    };
    [].slice.call(document.querySelectorAll('[data-open]')).forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); open(a.getAttribute('data-open')); });
    });
    seg.forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-v')); }); });
    notes.addEventListener('change', sendNotes);
    vf.addEventListener('load', sendNotes);
    dlg.querySelector('.v-close').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) {
      if (e.target !== dlg) return;
      var r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    });
    dlg.addEventListener('close', function () { document.body.classList.remove('v-open'); vf.src = 'about:blank'; });
  }

  /* ---------- slogan vs fact tabs ---------- */
  var tabs = [].slice.call(document.querySelectorAll('.wf-tabs [role="tab"]'));
  var pick = function (tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).classList.toggle('on', on);
    });
    if (focus) tab.focus();
  };
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { pick(t); });
    t.addEventListener('keydown', function (e) {
      var j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (j === undefined) return;
      e.preventDefault();
      pick(tabs[(j + tabs.length) % tabs.length], true);
    });
  });

  /* ---------- sticky bar once the hero is gone ---------- */
  var hero = document.querySelector('header.hero');
  var sticky = document.querySelector('.sticky');
  if (hero && sticky && hasIO) {
    var links = [].slice.call(sticky.querySelectorAll('a'));
    new IntersectionObserver(function (es) {
      var on = !es[0].isIntersecting;
      sticky.classList.toggle('on', on);
      sticky.setAttribute('aria-hidden', on ? 'false' : 'true');
      links.forEach(function (l) { l.tabIndex = on ? 0 : -1; });
    }, { threshold: 0 }).observe(hero);
  }

  /* ---------- reveal on scroll ---------- */
  var rev = [].slice.call(document.querySelectorAll('.reveal'));
  if (hasIO && !reduce) {
    var rio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    rev.forEach(function (el) { rio.observe(el); });
  } else {
    rev.forEach(function (el) { el.classList.add('in'); });
  }
})();
