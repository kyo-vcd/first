/* =========================================================
   SCENE 00 — 온기의 불씨 (도입)
   방식: 상태 단계형 + 클릭
   ---------------------------------------------------------
   부모 영역 : .scene-00          고정 화면 : .sticky-screen
   변경 대상 : .s00-coin (동전 · 동심원), .s00-line (문장), .s00-wire, .s00-start
   실행 조건
     step 1 (0.22~)  동전이 위로 올라가고 첫 문장이 나타난다
     step 2 (0.50~)  첫 문장이 위로 밀려 사라지고 "작은 동전 하나."
     step 3 (0.78~)  "당신의 작은 마음이 국경을 넘어 전장으로 향합니다." · 철조망 · 시작하기
     시작하기 클릭  → 바로 SCENE 01 로 스크롤한다
   ========================================================= */
(function () {
  'use strict';

  var u = Story.util;

  Story.register('s00', function (root) {
    var coin = root.querySelector('.s00-coin');
    var next = document.querySelector('.scene-01');

    // 금빛 먼지: 동전 둘레에서 천천히 떠오른다
    var dust = u.embers(root.querySelector('.s00-dust'), {
      rate: 14, speed: 18, size: 1.2, alpha: 0.7,
      colors: ['#ffd27a', '#e8b65a', '#c9963e'],
      area: function () {
        var r = coin.getBoundingClientRect(), a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 170;
        return { x: r.left + r.width / 2 + Math.cos(a) * d, y: r.top + r.height / 2 + Math.sin(a) * d * 0.8 };
      }
    });

    root.querySelector('.s00-start').addEventListener('click', function () {
      if (next) Story.scrollToScene(next, true);
    });

    return {
      steps: [0.22, 0.5, 0.78],
      gate: { ms: 1500, gesture: true },   // 문장 · 버튼이 다 나타난 뒤, 휠을 다시 굴리거나 다시 쓸어야 다음 문장으로
      resize: function () { dust.resize(); },
      visible: function (on) { if (on) dust.start(); else dust.stop(); }
    };
  });
})();
