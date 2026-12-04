/* =========================================================
   공통 스크립트: 스크롤 기반 장면 관리
   ---------------------------------------------------------
   구조
     <section class="scene" data-scene="s01">   ← 스크롤 기준 부모
       <div class="sticky-screen"> … </div>      ← 고정 화면
     </section>

   스크롤 애니메이션은 두 가지 방식을 지원한다 (class11 38쪽).

   1) 상태 단계형 (스크롤 트리거 + 시간 고정 전환)
      스크롤 진행률은 "지금 몇 번째 상태인가"만 정한다.
      상태가 바뀌면 <section>에 data-step="2" 와 누적 클래스 is-step-1, is-step-2 가 붙고
      실제 전환은 CSS transition 이 항상 같은 시간으로 재생한다.
      → 스크롤 속도와 상관없이 글자·이미지가 같은 속도로 바뀐다.
      문장을 읽게 하는 장면, 단계가 넘어가는 장면에 쓴다.

   2) 스크롤 연동형
      update(progress) 로 진행률 0~1 을 매 프레임 받아 값을 비례해서 바꾼다.
      스크롤 위치 자체가 의미인 변화(타임라인, 수치 증가)에 쓴다.
      진행률은 실제 스크롤 값을 부드럽게 따라가도록 보간해서 넘겨준다.

   장면 스크립트(js/scenes/sXX.js) 등록 예
     Story.register('s01', function (root) {
       return {
         steps: [0.12, 0.40, 0.68],            // (단계형) 상태가 넘어가는 진행률
         onStep: function (step, prev) { … },  // (단계형) 상태가 바뀔 때 1번 호출
         update: function (progress) { … },    // (연동형) 매 프레임 호출
         resize: function () { … },            // (선택) 화면 크기 변경 시
         snaps: [0, 0.1, …],                   // (선택) 터치 화면 멈춤 지점 (기본: 상태마다 한가운데)
         visible: function (on) { … }          // (선택) 화면에 보이기 시작 · 벗어남
         shown: function (on) { … }            // (선택) 장면 전환으로 나타남 · 사라짐 (.is-in)
       };
     });

   위로 스크롤하면 진행률이 줄어 이전 상태로 되돌아간다.
   ========================================================= */

(function (window, document) {
  'use strict';

  var factories = {};
  var scenes = [];
  var ticking = false;

  /* ---------- 장면 스크립트에서 쓰는 도구 ---------- */
  var util = {
    clamp: function (v, min, max) { return Math.min(max, Math.max(min, v)); },
    /** v 가 start~end 구간에서 0→1 로 변하는 값 */
    range: function (v, start, end) { return util.clamp((v - start) / (end - start), 0, 1); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    easeInOut: function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
    easeOut: function (t) { return 1 - Math.pow(1 - t, 3); },
    won: function (n) { return Math.round(n).toLocaleString('ko-KR') + '원'; },
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,

    /** 숫자가 from → to 로 올라가는 모션 (format: 숫자 → 문자열) */
    countUp: function (el, to, ms, format, from, html) {   // html: format이 HTML 문자열을 돌려줄 때
      format = format || function (n) { return Math.round(n).toLocaleString('ko-KR'); };
      from = from || 0;
      if (el._countRaf) cancelAnimationFrame(el._countRaf);
      var put = function (v) { if (html) el.innerHTML = v; else el.textContent = v; };
      if (util.reducedMotion || !ms) { put(format(to)); return; }
      var t0 = performance.now();
      (function step(now) {
        var k = util.clamp((now - t0) / ms, 0, 1);
        put(format(from + (to - from) * util.easeOut(k)));
        if (k < 1) el._countRaf = requestAnimationFrame(step);
      })(t0);
    },

    /** 위로 떠오르는 불씨 파티클 (canvas). 반환: { start, stop, resize, burst } */
    embers: function (canvas, opt) {
      opt = opt || {};
      var ctx = canvas.getContext('2d');
      var rate = opt.rate != null ? opt.rate : 40;   // 초당 입자 수 (0 이면 burst 로만)
      var colors = opt.colors || ['#ffb347', '#ff7a2f', '#ffd27a', '#e5262b'];
      var area = opt.area || function (w, h) { return { x: Math.random() * w, y: h * (0.6 + Math.random() * 0.4) }; };
      var parts = [], raf = 0, last = 0, acc = 0, w = 0, h = 0, dpr = 1;
      function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        w = canvas.clientWidth; h = canvas.clientHeight;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      }
      function spawn(p) {
        p = p || area(w, h);
        parts.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 30, vy: -(30 + Math.random() * (opt.speed || 70)),
          life: 0, max: 1.2 + Math.random() * 2, r: 0.6 + Math.random() * (opt.size || 1.8),
          c: colors[(Math.random() * colors.length) | 0], wob: Math.random() * 6 });
      }
      function frame(now) {
        var dt = Math.min((now - last) / 1000, 0.05); last = now;
        acc += dt * rate;
        while (acc > 1) { spawn(); acc -= 1; }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'lighter';
        for (var i = parts.length - 1; i >= 0; i--) {
          var q = parts[i];
          q.life += dt;
          if (q.life > q.max) { parts.splice(i, 1); continue; }
          q.x += (q.vx + Math.sin(q.life * 3 + q.wob) * 14) * dt;
          q.y += q.vy * dt;
          var a = Math.sin(Math.PI * q.life / q.max);
          ctx.globalAlpha = a * (opt.alpha || 0.9);
          ctx.fillStyle = q.c;
          ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        raf = requestAnimationFrame(frame);
      }
      return {
        resize: resize,
        start: function () { if (raf || util.reducedMotion) return; resize(); last = performance.now(); raf = requestAnimationFrame(frame); },
        stop: function () { cancelAnimationFrame(raf); raf = 0; },
        burst: function (x, y, n) { for (var i = 0; i < (n || 30); i++) spawn({ x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 20 }); },
        setRate: function (r) { rate = r; }
      };
    }
  };

  /* ---------- 장면끼리 함께 쓰는 값 ----------
     amount: S01 에서 고른 후원 금액. 바뀌면 document 에 'story:amount' 이벤트가 난다. */
  var shared = { amount: 10000 };
  function setAmount(n) {
    shared.amount = n;
    document.dispatchEvent(new CustomEvent('story:amount', { detail: n }));
  }

  function register(id, factory) {
    factories[id] = factory;
  }

  /* 화면 높이: 모바일 주소창이 나타나거나 숨어도 변하지 않는 값(100lvh)을 쓴다.
     innerHeight 를 쓰면 주소창이 움직일 때마다 진행률이 밀려 상태가 저절로 바뀐다. */
  var probe = null;
  function viewH() {
    if (!probe) {
      probe = document.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100lvh;visibility:hidden;pointer-events:none;';
      document.body.appendChild(probe);
    }
    return probe.offsetHeight || window.innerHeight;
  }

  /* 섹션의 스크롤 진행률 0~1 */
  /* 장면 전환: 두 번째 장면부터 앞 장면의 마지막 화면 위로 겹쳐 시작한다 (겹치는 구간 lead).
     구간의 가운데를 지나면 앞 장면이 먼저 사라지고 이 장면이 나타난다 (.is-out → .is-in).
     장면 안의 상태 전환처럼 CSS transition 이 정해진 시간으로 재생해 스크롤 속도와 상관없다.
     구간 길이는 장면 안 상태 하나와 비슷하게 (데스크톱 36%, 터치 화면 50% 화면 높이). */
  var XFADE = window.matchMedia('(pointer: coarse)').matches ? 0.5 : 0.36;   // css --xfade 와 같게

  /* 섹션의 스크롤 진행률 0~1
     lead: 나타나는 크로스페이드 구간, tail: 다음 장면이 겹쳐 오는 구간 (px) — 둘 다 진행률에서 뺀다 */
  function progressOf(el, lead, tail) {
    lead = lead || 0; tail = tail || 0;
    var top = el.getBoundingClientRect().top + Math.max(0, window.scrollY - gate.cap);   // 멈춤 위치 너머는 계산하지 않는다
    var total = el.offsetHeight - viewH() - lead - tail;
    if (total <= 0) return top <= -lead ? 1 : 0;
    return util.clamp((-top - lead) / total, 0, 1);
  }

  /* 장면 안의 진행률 p 위치로 바로 스크롤 (연동형 장면의 슬라이더용) */
  function scrollToProgress(el, p) {
    var s = null;
    scenes.forEach(function (x) { if (x.el === el) s = x; });
    if (!s) return;
    var total = el.offsetHeight - viewH() - s.lead - s.tail;
    freeScroll(400);
    window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top + s.lead + util.clamp(p, 0, 1) * total);
  }

  /* 장면이 다 나타난 위치로 스크롤 (장면 안 "다음" 버튼용) */
  function scrollToScene(el, instant) {   // instant: 부드럽게 흐르지 않고 바로 이동
    var s = null;
    scenes.forEach(function (x) { if (x.el === el) s = x; });
    var y = window.scrollY + el.getBoundingClientRect().top + (s ? s.lead : 0) + 1;
    freeScroll(instant ? 300 : 1500);
    window.scrollTo({ top: y, behavior: util.reducedMotion || instant ? 'auto' : 'smooth' });
  }

  /* 진행률이 지나간 경계 수 = 현재 상태 번호 (0부터) */
  function stepOf(p, steps) {
    var n = 0;
    for (var i = 0; i < steps.length; i++) if (p >= steps[i]) n = i + 1;
    return n;
  }

  /* ---------- 단계형: 상태 클래스 적용 ---------- */
  function applyStep(s, step) {
    if (step === s.step) return;
    var prev = s.step;
    s.step = step;
    s.el.dataset.step = String(step);
    for (var i = 1; i <= s.api.steps.length; i++) {
      s.el.classList.toggle('is-step-' + i, i <= step);
    }
    if (s.api.onStep) s.api.onStep(step, prev);
  }

  /* ---------- 터치 화면용 멈춤 지점 ----------
     상태마다 한가운데 진행률 위치에 .snap-point 를 둔다 (CSS scroll-snap, 터치 화면에서만 동작).
     한 번 쓸면 다음 상태에서 멈춰 상태가 여러 개 연달아 넘어가지 않는다. */
  function placeSnapPoints(s) {
    var steps = s.api.steps || [];
    var rest = [0];
    for (var i = 0; i < steps.length; i++) {
      rest.push((steps[i] + (i + 1 < steps.length ? steps[i + 1] : 1)) / 2);
    }
    if (s.api.snaps) rest = s.api.snaps;      // 연동형 구간은 장면이 직접 지점을 정한다
    if (!s.snaps) {
      s.snaps = rest.map(function () {
        var m = document.createElement('div');
        m.className = 'snap-point';
        m.setAttribute('aria-hidden', 'true');
        s.el.appendChild(m);
        return m;
      });
    }
    var total = Math.max(0, s.el.offsetHeight - viewH() - s.lead - s.tail);
    s.rest = rest.map(function (v) { return Math.round(s.lead + v * total); });   // 장면 안 위치(px)
    s.snaps.forEach(function (m, i) { m.style.top = s.rest[i] + 'px'; });
  }

  /* ---------- 빠른 스크롤 · 스와이프에도 상태를 건너뛰지 않게 ----------
     모든 장면의 상태를 차례로 늘어놓고(문서 기준 px), 아래로 스크롤할 때 다음 상태가
     시작되는 위치(limit)를 넘으려면 지금 상태의 문장이 다 나타나고 GATE_AFTER 가 지났어야 한다.
     (글자가 든 요소의 transition 만 센다. 불빛 · 효과 · 버튼 · 지도 표시는 기다리지 않고 이어진다)
     멈추는 곳은 장면이 나타날 때와 단계(steps)가 바뀔 때. 문장이 없는 단계는 바로 지나간다.
     아직이면 다음 상태 바로 앞에서 멈춘다. 휠 · 손가락 움직임은 미리 막고(preventDefault),
     관성 스크롤은 위치를 되돌린 뒤 잠깐 스크롤을 멈춰 끊는다.
     위로 스크롤할 때, 버튼 · 슬라이더로 이동할 때(Story.scrollToScene/Progress), Home · End 키,
     스크롤 막대 끌기, 새로고침 뒤 위치 복원은 막지 않는다. */
  var GATE_AFTER = 100;     // 문장이 다 나타난 뒤 다음 상태로 넘어가기 전 쉬는 시간
  var GATE_MIN = 120;       // 상태가 바뀐 직후 문장 모션이 시작되기를 기다리는 시간
  var GATE_MAX = 4000;      // 끝을 못 받아도 이 시간이 지나면 넘어간다
  var gate = { pts: [], idx: -1, at: 0, cap: Infinity, gliding: false, lastWheel: 0, touchY0: null, freeUntil: 0, user: false, dragging: false, touchY: null, lastTouch: false };

  function buildGate() {
    var pts = [];
    scenes.forEach(function (s) {
      if (!s.rest) return;
      var top = s.el.getBoundingClientRect().top + window.scrollY;
      var total = Math.max(0, s.el.offsetHeight - viewH() - s.lead - s.tail);
      var px = function (v) { return s.lead + v * total; };
      // 멈추는 곳: 장면이 나타날 때, 그리고 문장이 바뀌는 단계마다 (작은 모션 · 버튼 · 지도 표시는 끊지 않는다)
      var lims = [s.lead * 0.5].concat(s.api.steps ? s.api.steps.map(px)
        : s.rest.slice(1).map(function (v, i) { return (s.rest[i] + v) / 2; }));
      lims.forEach(function (v, i) {
        // 넘어갈 때 도착할 곳: 이 상태의 멈춤 자리 (경계에 세우면 휴대폰의 스크롤 맞춤이 앞 상태로 되돌린다)
        var end = i + 1 < lims.length ? lims[i + 1] : Infinity, to = v + 2;
        s.rest.forEach(function (r) { if (to === v + 2 && r > v && r < end - 2) to = r; });
        pts.push({ limit: Math.round(top + v), to: Math.round(top + to), scene: s });
      });
    });
    pts.sort(function (a, b) { return a.limit - b.limit; });
    gate.pts = pts;
    gate.rests = [];                                        // 모든 멈춤 자리 (문서 기준 px)
    scenes.forEach(function (s) {
      if (!s.rest) return;
      var top = s.el.getBoundingClientRect().top + window.scrollY;
      s.rest.forEach(function (r) { gate.rests.push(Math.round(top + r)); });
    });
    gate.rests.sort(function (a, b) { return a - b; });
    syncGate();
  }

  /* 지금 위치의 상태로 맞춘다 (위로 갔거나 버튼으로 이동한 뒤) */
  function syncGate() {
    var y = window.scrollY, i = -1;
    while (i + 1 < gate.pts.length && gate.pts[i + 1].limit <= y) i++;
    gate.idx = i;
    gate.at = -1e9;                                         // 이미 다 보인 것으로 친다
  }

  function isFree(now) { return !gate.user || gate.dragging || now < gate.freeUntil || util.reducedMotion; }

  /* 지금 상태가 충분히 보였는가 */
  function canAdvance(now) {
    var cur = gate.pts[gate.idx];
    if (!cur) return true;
    var s = cur.scene;
    if (now - gate.at >= GATE_MAX) return true;
    if (s.api.steps && s.want !== s.step) return false;                  // 장면이 아직 이 상태를 그리지 않았다
    var start = Math.max(gate.at, s.stepAt || 0);                         // 상태가 실제로 바뀐 때부터
    if (now - start < GATE_MIN) return false;
    if (s.texting.length) return false;                                   // 문장이 나타나는 중
    return s.textAt < start || now - s.textAt >= GATE_AFTER;
  }

  /* 문장 모션 (글자가 든 요소의 transition, 버튼 제외) 이 도는 중인지 센다 */
  function isText(el) {
    return el && !el.closest('button, a, input') && /\S/.test(el.textContent || '') && !el.querySelector('img, canvas, svg');
  }
  function watchText(s) {
    s.texting = []; s.textAt = -1e9;
    function drop(e) {
      var n = s.texting.length;
      for (var i = n - 1; i >= 0; i--) if (s.texting[i].t === e.target && s.texting[i].p === e.propertyName) s.texting.splice(i, 1);
      if (n && !s.texting.length) { s.textAt = performance.now(); requestTick(); }
    }
    s.el.addEventListener('transitionrun', function (e) {
      if (e.propertyName !== 'opacity' || !isText(e.target)) return;   // 글자가 선명해지는 때까지만 (떠오르는 꼬리는 기다리지 않음)
      s.texting.push({ t: e.target, p: e.propertyName });
      if (s.texting.length > 100) s.texting.shift();
    });
    s.el.addEventListener('transitionend', drop);
    s.el.addEventListener('transitioncancel', drop);
  }

  /* 다음 상태가 시작되기 직전 위치 (아래로 갈 수 있는 끝) */
  function stopY() {
    var next = gate.pts[gate.idx + 1];
    return next ? next.limit - 2 : Infinity;
  }

  function onGateScroll() {
    if (!gate.pts.length) return;
    var now = performance.now(), y = window.scrollY;
    if (y <= gate.cap) gate.cap = Infinity;
    if (isFree(now)) { gate.cap = Infinity; syncGate(); return; }
    if (gate.idx >= 0 && y < gate.pts[gate.idx].limit) { syncGate(); return; }   // 위로 돌아감
    var next = gate.pts[gate.idx + 1];
    if (!next || y < next.limit) return;
    if (!canAdvance(now)) { hold(stopY()); return; }
    gate.cap = Infinity;
    gate.idx++;
    gate.at = now;
    var after = gate.pts[gate.idx + 1];
    if (after && y >= after.limit) hold(after.limit - 2);   // 한 번에 여러 상태를 지나쳤다면 이 상태로
  }

  function hold(y) {
    gate.cap = y;                                           // 스크롤이 실제로 되돌아오기 전에도 장면은 이 위치로 계산
    window.scrollTo({ top: y, behavior: 'auto' });
    if (gate.lastTouch) {                                   // 손가락을 뗀 뒤 이어지는 관성 스크롤을 끊는다
      var html = document.documentElement;
      html.style.overflow = 'hidden';
      setTimeout(function () { html.style.overflow = ''; }, 60);
    }
  }

  /* 문장이 다 보인 상태에서 한 번 굴리거나 쓸면 다음 상태까지 부드럽게 넘어간다 */
  function canGlide(now, dy, touch) {
    var cur = gate.pts[gate.idx], next = gate.pts[gate.idx + 1], y = window.scrollY;
    if (!cur || !next || gate.gliding || isFree(now) || !canAdvance(now)) return false;
    var s = cur.scene;
    // 단계형 장면은 상태가 시간으로 재생되므로 늘 넘긴다. 스크롤 연동 장면(지도 · 타임라인)은 문장이 나온 상태에서만
    // 휴대폰은 멈춤 자리마다 한 칸씩 넘긴다 (스크롤 맞춤이 늘 있으므로)
    if (!touch && s.api.update && s.textAt < Math.max(gate.at, s.stepAt || 0)) return false;
    var gap = next.limit - y;                               // (경계까지 거리로 판단, 도착은 멈춤 자리)
    return gap > dy && (touch || gap < viewH() * 1.5);
  }
  function glide(touch) {
    var to = gate.pts[gate.idx + 1].to, y0 = window.scrollY;
    if (touch) gate.rests.some(function (r) { if (r > y0 + 8) { to = Math.min(to, r); return true; } });   // 바로 다음 멈춤 자리까지
    var from = y0, t0 = performance.now(), d = 520;
    gate.gliding = true;
    (function step() {
      var k = Math.min(1, (performance.now() - t0) / d);
      window.scrollTo({ top: from + (to - from) * (1 - Math.pow(1 - k, 3)), behavior: 'auto' });
      if (k < 1) requestAnimationFrame(step); else gate.gliding = false;
    })();
  }

  /* 사용자의 입력 */
  function onWheel(e) {
    var now = performance.now();
    gate.user = true;
    gate.lastTouch = false;
    var fresh = now - gate.lastWheel > 200;                 // 잠깐 멈췄다 새로 굴림
    gate.lastWheel = now;
    if (gate.gliding && e.deltaY > 0) { e.preventDefault(); return; }
    if (e.deltaY <= 0 || isFree(now) || !gate.pts.length) return;
    var dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewH() : 1);
    var y = window.scrollY;
    if (gate.idx >= 0 && y < gate.pts[gate.idx].limit) syncGate();
    if (fresh && canGlide(now, dy)) { e.preventDefault(); glide(); return; }
    var next = gate.pts[gate.idx + 1];
    if (next && y + dy >= next.limit && !canAdvance(now)) {
      e.preventDefault();
      if (y < stopY()) window.scrollTo({ top: stopY(), behavior: 'auto' });
    }
  }
  function onTouchStart(e) {
    gate.user = true;
    gate.lastTouch = true;
    gate.touchY = gate.touchY0 = e.touches[0] ? e.touches[0].clientY : null;
  }
  function onTouchEnd() {
    if (gate.touchY0 == null || gate.touchY == null) return;
    var swipe = gate.touchY0 - gate.touchY;                 // 위로 쓸어 올린 거리
    gate.touchY0 = null;
    if (swipe > 30 && canGlide(performance.now(), 0, true)) {
      var html = document.documentElement;                  // 관성 스크롤을 끊고 다음 상태로
      html.style.overflow = 'hidden';
      setTimeout(function () { html.style.overflow = ''; glide(true); }, 30);
    }
  }
  function onTouchMove(e) {
    var t = e.touches[0];
    if (!t || gate.touchY == null) return;
    var up = t.clientY < gate.touchY;                       // 손가락이 위로 = 아래로 스크롤
    gate.touchY = t.clientY;
    var now = performance.now();
    if (!up || isFree(now) || !gate.pts.length) return;
    var next = gate.pts[gate.idx + 1];
    if (next && window.scrollY >= stopY() - 1 && !canAdvance(now) && e.cancelable) e.preventDefault();
  }
  function onKey(e) {
    gate.user = true;
    gate.lastTouch = false;
    if (e.key === 'End' || e.key === 'Home') freeScroll(1500);
  }
  function onMouseDown(e) {                                 // 스크롤 막대를 끄는 동안은 막지 않는다
    gate.user = true;
    if (e.clientX >= document.documentElement.clientWidth) gate.dragging = true;
  }
  function onMouseUp() { if (gate.dragging) { gate.dragging = false; syncGate(); } }

  /* 버튼 · 슬라이더로 이동할 때는 잠시 막지 않는다 */
  function freeScroll(ms) { gate.freeUntil = performance.now() + (ms || 1200); }

  /* ---------- 스크롤·리사이즈 처리 ---------- */
  var SMOOTH = 0.14;        // 연동형: 1프레임(60fps)에 남은 거리의 14%를 따라간다
  var STEP_GAP_MS = 500;    // 단계형: 상태가 연달아 넘어갈 때 최소 간격
  var lastTime = 0;

  function tick(now) {
    ticking = false;
    onGateScroll();                                         // 상태를 정하기 전에 멈춤 위치부터 확인한다
    var dt = lastTime ? Math.min((now - lastTime) / 16.67, 4) : 1;
    lastTime = now;
    var k = util.reducedMotion ? 1 : 1 - Math.pow(1 - SMOOTH, dt);
    var vh = window.innerHeight;
    var moving = false;

    var over = Math.max(0, window.scrollY - gate.cap);        // 멈춤 위치를 넘어 관성으로 밀려간 만큼은 없던 것으로
    scenes.forEach(function (s) {
      var r = s.el.getBoundingClientRect();
      var rect = { top: r.top + over, bottom: r.bottom + over, height: r.height };
      // 장면 전환: 겹치는 구간의 가운데를 지나면 앞 장면 → 이 장면 (화면 밖 장면도 갱신해 값이 남지 않게)
      if (s.lead) {
        // 한 번 나타난 뒤에는 조금(24px) 되돌아가는 정도로는 전환을 취소하지 않는다
        var shown = -rect.top >= s.lead * 0.5 - (s.shown ? 24 : 0);
        if (shown !== s.shown) {
          s.shown = shown;
          s.el.classList.toggle('is-in', shown);
          var prev = scenes[scenes.indexOf(s) - 1];
          if (prev) prev.el.classList.toggle('is-out', shown);
          if (s.api.shown) s.api.shown(shown);
        }
      }

      // 화면 근처에 있는 장면만 진행률 · 상태를 갱신한다
      var near = !(rect.bottom < -vh || rect.top > vh * 2);
      if (near && !s.near) s.dirty = true;     // 멀리서 돌아오면 한 칸씩 되감지 않고 바로 맞춘다
      s.near = near;
      if (!near) return;
      s.target = progressOf(s.el, s.lead, s.tail);

      // 단계형: 스크롤 위치가 정한 상태로 한 칸씩 간다 (전환 속도는 CSS 가 정함).
      // 빠르게 지나가도 상태 사이에 STEP_GAP_MS 를 두어 전환이 겹치거나 중간에 끊기지 않는다.
      if (s.api.steps) {
        var want = s.want = stepOf(s.target, s.api.steps);
        if (want !== s.step) {
          if (s.dirty || util.reducedMotion || s.step < 0) {
            applyStep(s, want);
          } else if (now - s.stepAt >= STEP_GAP_MS) {
            applyStep(s, s.step + (want > s.step ? 1 : -1));
            s.stepAt = now;
          }
          if (want !== s.step) moving = true;   // 아직 따라가는 중
        }
      }

      // 연동형: 보간한 진행률을 넘긴다
      if (s.api.update) {
        var p = s.dirty ? s.target : s.progress + (s.target - s.progress) * k;
        if (Math.abs(s.target - p) < 0.0005) p = s.target;
        else moving = true;
        if (p !== s.progress || s.dirty) {
          s.progress = p;
          s.api.update(p);
        }
      }
      s.dirty = false;
    });

    if (moving) requestTick();
    else lastTime = 0;
  }

  function requestTick() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(tick);
    }
  }

  /* 폭이나 기준 높이가 실제로 바뀔 때만 장면을 다시 계산한다
     (모바일 주소창이 움직일 때 생기는 resize 는 건너뛴다) */
  var lastSize = '';
  function onResize() {
    var size = document.documentElement.clientWidth + 'x' + viewH();
    if (size === lastSize) { requestTick(); return; }
    lastSize = size;
    scenes.forEach(function (s, i) {
      s.lead = i > 0 ? Math.round(viewH() * XFADE) : 0;
      s.tail = i < scenes.length - 1 ? Math.round(viewH() * XFADE) : 0;
      if (s.api.steps || s.api.snaps) placeSnapPoints(s);
      if (s.api.resize) s.api.resize();
      s.dirty = true;
    });
    buildGate();
    requestTick();
  }

  // 새로고침하면 늘 첫 장면부터 (브라우저의 스크롤 위치 복원을 끈다)
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.addEventListener('pageshow', function (e) { if (!e.persisted) window.scrollTo(0, 0); });

  function start() {
    window.scrollTo(0, 0);
    var els = document.querySelectorAll('[data-scene]');
    Array.prototype.forEach.call(els, function (el) {
      var factory = factories[el.dataset.scene];
      if (!factory) return;
      var api = factory(el) || {};
      var s = { el: el, api: api, progress: -1, target: 0, step: -1, stepAt: 0, dirty: true, lead: 0, tail: 0, shown: null };
      watchText(s);
      scenes.push(s);
      if (api.steps) applyStep(s, 0);
    });
    // 장면이 화면에 보일 때만 반복 애니메이션을 돌린다 (api.visible(true|false))
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          scenes.forEach(function (s) {
            if (s.el === e.target && s.api.visible) s.api.visible(e.isIntersecting);
          });
        });
      }, { rootMargin: '10% 0px' });
      scenes.forEach(function (s) { if (s.api.visible) io.observe(s.el); });
    }
    window.addEventListener('scroll', function () { onGateScroll(); requestTick(); }, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('resize', onResize);
    onResize();
  }

  window.Story = {
    register: register,
    util: util,
    progressOf: progressOf,
    scrollToScene: scrollToScene,
    scrollToProgress: scrollToProgress,
    shared: shared,
    setAmount: setAmount
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    // 장면 스크립트가 모두 등록된 뒤 시작한다
    window.setTimeout(start, 0);
  }
})(window, document);
