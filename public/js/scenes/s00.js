/* =========================================================
   SCENE 00 — 생명선 (도입)
   방식: 상태 단계형 + 클릭
   ---------------------------------------------------------
   부모 영역 : .scene-00          고정 화면 : .sticky-screen
   변경 대상 : .s00-ekg (심전도 canvas), .s00-hr, .s00-line (문장), .s00-start
   실행 조건
     step 0          화면 가운데 붉은 점 · 왼쪽 대기선 · HR ---
     step 1 (0.22~)  대기선이 심전도로 바뀌며 아래로 내려가 깜빡이고, 첫 문구
     step 2 (0.50~)  두 번째 문구로 교체
     step 3 (0.78~)  세 번째 문구 · 시작하기
     시작하기 클릭  → 바로 SCENE 01 로 스크롤한다
   ========================================================= */
(function () {
  'use strict';

  var u = Story.util;

  // 한 박동의 파형 (0~1 → 위쪽이 +)
  function beat(p) {
    function bump(c, w, h) { var d = (p - c) / w; return h * Math.exp(-d * d); }
    return bump(0.14, 0.035, 0.12)            // P
      - bump(0.33, 0.016, 0.14)              // Q
      + bump(0.36, 0.019, 1)                  // R
      - bump(0.392, 0.019, 0.5)              // S
      + bump(0.6, 0.06, 0.22);                // T
  }

  Story.register('s00', function (root) {
    var canvas = root.querySelector('.s00-ekg');
    var ctx = canvas.getContext('2d');
    var next = document.querySelector('.scene-01');

    var W = 0, H = 0, dpr = 1, STEP = 2;
    var ys, ts;                  // 열마다 높이(0~1)와 그린 시각
    var clock = 0, head = 0;     // 가상 시계(초) · 쓸고 있는 x
    var running = false, raf = 0, last = 0;
    var amp = 0, base = 0.5, pulse = 0, lastBeat = -1;
    var target = { amp: 0, base: 0.5 };
    var spacing = 300, speed = 360;

    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      spacing = Math.max(170, W * 0.155);
      speed = spacing * 1.2;                  // 분당 72회
      var n = Math.ceil(W / STEP) + 1, old = ys;
      ys = new Float32Array(n); ts = new Float32Array(n);
      for (var i = 0; i < n; i++) {
        var x = i * STEP;
        ys[i] = old && i < old.length ? old[i] : 0;
        // 처음: 가운데 점 왼쪽은 방금 지나온 선, 오른쪽은 오래된 선
        ts[i] = x <= W / 2 ? clock - (W / 2 - x) / speed : clock - (W / speed) * 1.2;
      }
      if (!head) head = W / 2;
      draw();
    }

    function write(x0, x1) {
      for (var x = x0; x < x1; x += 1) {
        var i = Math.round(x / STEP);
        if (i < 0 || i >= ys.length) continue;
        var ph = (x / spacing) % 1;
        ys[i] = beat(ph) * amp;
        ts[i] = clock;
      }
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      amp += (target.amp - amp) * Math.min(1, dt * 1.6);
      base += (target.base - base) * Math.min(1, dt * 2.2);
      if (target.amp > 0) {
        clock += dt;
        var from = head;
        head += speed * dt;
        if (head >= W) { write(from, W); head -= W; from = 0; }
        write(from, head);
        var b = Math.floor(head / spacing + 0.64);
        if (b !== lastBeat) { lastBeat = b; pulse = 1; }
      }
      pulse *= Math.exp(-dt * 3.2);
      draw();
    }

    function draw() {
      if (!W) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var by = H * base, A = Math.min(H * 0.1, W * 0.16);
      var period = W / speed;
      var blink = target.amp > 0 ? 0.62 + 0.38 * pulse : 1;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';

      // 나이에 따라 묶어서 그린다 (오래될수록 흐리게)
      var BANDS = 14, n = ys.length;
      for (var band = 0; band < BANDS; band++) {
        ctx.beginPath();
        var open = false;
        for (var i = 0; i < n; i++) {
          var age = (clock - ts[i]) / period;
          var bi = Math.min(BANDS - 1, Math.floor(Math.max(0, age) * BANDS));
          var x = i * STEP;
          if (bi === band && (target.amp === 0 || x <= head + STEP || x > head + 8)) {
            var y = by - ys[i] * A;
            if (!open) { ctx.moveTo(x - (i ? STEP : 0), by - (i ? ys[i - 1] : ys[i]) * A); open = true; }
            ctx.lineTo(x, y);
          } else open = false;
        }
        var t = band / (BANDS - 1);
        var a = (1 - t) * 0.85 + 0.12;
        ctx.strokeStyle = band === 0 ? 'rgba(255,225,220,' + (0.9 * blink) + ')'
          : band === 1 ? 'rgba(240,120,110,' + (0.9 * blink) + ')'
          : 'rgba(200,36,32,' + (a * blink) + ')';
        ctx.lineWidth = band < 2 ? 2.6 : 2.2;
        ctx.shadowColor = 'rgba(230,40,34,' + (0.8 * a * blink) + ')';
        ctx.shadowBlur = 12;
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // 발광 점
      var hi = Math.max(0, Math.min(ys.length - 1, Math.round(head / STEP)));
      var hx = head, hy = by - ys[hi] * A;
      var r = Math.max(26, W * 0.022) * (target.amp > 0 ? 0.75 + 0.25 * pulse : 1);
      var g = ctx.createRadialGradient(hx, hy, 0, hx, hy, r);
      g.addColorStop(0, 'rgba(255,90,70,0.85)');
      g.addColorStop(0.35, 'rgba(220,40,30,0.4)');
      g.addColorStop(1, 'rgba(180,20,15,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff6f0';
      ctx.beginPath(); ctx.arc(hx, hy, 3.2, 0, Math.PI * 2); ctx.fill();
      // 대기 상태: 화면 가운데 큰 붉은 기운
      if (target.amp === 0 && amp < 0.02) {
        var R = Math.min(W, H) * 0.32;
        var g2 = ctx.createRadialGradient(hx, hy, 0, hx, hy, R);
        g2.addColorStop(0, 'rgba(120,20,14,0.22)');
        g2.addColorStop(1, 'rgba(120,20,14,0)');
        ctx.fillStyle = g2;
        ctx.beginPath(); ctx.arc(hx, hy, R, 0, Math.PI * 2); ctx.fill();
      }
    }

    function start() {
      if (running) return;
      running = true; last = performance.now();
      if (!u.reducedMotion) raf = requestAnimationFrame(frame);
    }
    function stop() { running = false; cancelAnimationFrame(raf); raf = 0; }

    root.querySelector('.s00-start').addEventListener('click', function () {
      if (next) Story.scrollToScene(next, true);
    });

    size();

    return {
      steps: [0.22, 0.5, 0.78],
      onStep: function (step) {
        var mobile = W < 640;
        target.amp = step >= 1 ? 1 : 0;
        target.base = step >= 1 ? (mobile ? 0.64 : 0.67) : 0.5;
        if (u.reducedMotion) { amp = target.amp; base = target.base; draw(); }
      },
      resize: size,
      visible: function (on) { if (on) start(); else stop(); }
    };
  });
})();
