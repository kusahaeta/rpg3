'use strict';
// ふりーむ版だけで読みこむ（freem/build.mjs が js/freem.js として入れ、ほかのスクリプトより先に読む）
// ・NYANKO_PLATFORM：読みこみなおすと遊べなくなる所を、ふりーむ向けに変える（Lang.set）
// ・「スマホを横にしてね」の入れ物：ふりーむでは index.html に文を書けないので、ここで作る（文は main.js が今の言語で入れる）
window.NYANKO_PLATFORM = 'freem';
(() => {
  const el = document.createElement('div'); el.id = 'rotate';
  const phone = document.createElement('div'); phone.className = 'rt-phone';
  el.append(phone, document.createElement('b'), document.createElement('small'));
  document.body.appendChild(el);
})();
