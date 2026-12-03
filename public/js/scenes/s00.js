/* =========================================================
   SCENE 00 — 온기의 불씨 (도입)
   방식: 상태 단계형 + 클릭
   ---------------------------------------------------------
   부모 영역 : .scene-00          고정 화면 : .sticky-screen
   변경 대상 : .s00-coin (동전 · 동심원), .s00-line / .s00-past (문장), .s00-wire, .s00-start,
               .s00-slot · .s00-tanks (시작 후 전환)
   실행 조건
     step 1 (0.22~)  동전이 위로 올라가고 첫 문장이 나타난다
     step 2 (0.50~)  첫 문장이 작게 위로 밀려나고 "작은 동전 하나."
     step 3 (0.78~)  "당신의 작은 마음이 국경을 넘어 전장으로 향합니다." · 철조망 · 시작하기
     시작하기 클릭  → .is-go: 동전이 투입구로 빨려 들고, SCENE 01 수조가 같은 자리에 아래에서 그려진 뒤
                     SCENE 01 로 스크롤한다
   유지 조건 : 다시 이 장면으로 돌아오면(.is-out 이 풀리면) 시작 전 상태로 되돌린다
   ========================================================= */
(function () {
  'use strict';

  var u = Story.util;

  Story.register('s00', function (root) {
    var screen = root.querySelector('.sticky-screen');
    var coin = root.querySelector('.s00-coin');
    var tanks = root.querySelector('.s00-tanks');
    var start = root.querySelector('.s00-start');
    var next = document.querySelector('.scene-01');
    var goTimer = 0, went = false;

    // 금빛 먼지: 동전 둘레에서 천천히 떠오른다
    var dust = u.embers(root.querySelector('.s00-dust'), {
      rate: 14, speed: 18, size: 1.2, alpha: 0.7,
      colors: ['#ffd27a', '#e8b65a', '#c9963e'],
      area: function (w, h) {
        var r = coin.getBoundingClientRect(), a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 170;
        return { x: r.left + r.width / 2 + Math.cos(a) * d, y: r.top + r.height / 2 + Math.sin(a) * d * 0.8 };
      }
    });

    /* SCENE 01 수조 틀의 위치(고정 화면 기준)를 재서 같은 자리에 선을 놓는다.
       SCENE 01 은 나타나기 전 살짝 확대돼 있으므로 offset 값(변형 무시)으로 잰다. */
    function placeTanks() {
      tanks.innerHTML = '';
      if (!next) return;
      var nextScreen = next.querySelector('.sticky-screen');
      var sx = screen.clientWidth / (nextScreen.clientWidth || 1);
      Array.prototype.forEach.call(next.querySelectorAll('.s01-tank-box'), function (box) {
        var x = 0, y = 0, el = box;
        while (el && el !== nextScreen) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; }
        var t = document.createElement('i');
        t.className = 's00-tank';
        t.style.left = x * sx + 'px';
        t.style.top = y + 'px';
        t.style.width = box.offsetWidth + 'px';
        t.style.height = box.offsetHeight + 'px';
        tanks.appendChild(t);
      });
    }

    function reset() {
      clearTimeout(goTimer);
      went = false;
      root.classList.remove('is-go');
      start.disabled = false;
    }

    start.addEventListener('click', function () {
      if (root.classList.contains('is-go')) return;
      placeTanks();
      void tanks.offsetWidth;
      root.classList.add('is-go');
      start.disabled = true;
      goTimer = setTimeout(function () {
        went = true;
        if (next) Story.scrollToScene(next);
      }, u.reducedMotion ? 0 : 2600);
    });

    // 다음 장면에서 다시 돌아오면 시작 전 상태로
    new MutationObserver(function () {
      if (went && !root.classList.contains('is-out')) reset();
    }).observe(root, { attributes: true, attributeFilter: ['class'] });

    return {
      steps: [0.22, 0.5, 0.78],
      onStep: function (step) { if (step < 3) reset(); },
      resize: function () { dust.resize(); if (root.classList.contains('is-go')) placeTanks(); },
      visible: function (on) { if (on) dust.start(); else dust.stop(); }
    };
  });
})();
