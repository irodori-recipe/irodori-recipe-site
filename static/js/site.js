// 彩レシピ 公式HP — 小さな補助スクリプト（なくてもページは使えます）
(function () {
  'use strict';

  // カレンダー：今日の日付に印を付ける
  var d = new Date();
  var today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  var cell = document.querySelector('.cal__cell[data-date="' + today + '"]');
  if (cell) cell.classList.add('is-today');

  // 使用報告タグのコピー
  if (navigator.clipboard) {
    document.querySelectorAll('[data-copy-target]').forEach(function (btn) {
      btn.hidden = false;
      btn.addEventListener('click', function () {
        var target = document.getElementById(btn.getAttribute('data-copy-target'));
        if (!target) return;
        navigator.clipboard.writeText(target.textContent.trim()).then(function () {
          btn.textContent = 'コピーしました';
          setTimeout(function () { btn.textContent = 'コピー'; }, 2000);
        });
      });
    });
  }

  // ルセコロ：カードを押すと拡大
  var dialog = document.querySelector('.lightbox');
  if (dialog && typeof dialog.showModal === 'function') {
    var img = dialog.querySelector('.lightbox__img');
    var caption = dialog.querySelector('.lightbox__caption');
    document.querySelectorAll('.js-zoom').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        var thumb = link.querySelector('img');
        img.src = link.getAttribute('href');
        img.alt = thumb ? thumb.alt : '';
        caption.textContent = link.getAttribute('data-caption') || '';
        dialog.showModal();
      });
    });
    // 背景を押しても閉じる
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', function () { img.removeAttribute('src'); });
  }

  // 商品カタログ：検索と絞り込み（状態はURLに入れる）
  var tools = document.querySelector('.shop-tools');
  if (tools) {
    var input = tools.querySelector('.shop-search');
    var count = document.querySelector('.shop-count');
    var empty = document.querySelector('.shop-empty');
    var clearBtns = document.querySelectorAll('[data-shop-clear]');
    var ohayoLinks = document.querySelectorAll('.shop-ohayo');
    // 全角半角・大文字小文字の違いをなくす
    var normalize = function (s) { return s.normalize('NFKC').toLowerCase(); };
    var groups = Array.from(tools.querySelectorAll('.filter-group')).map(function (el) {
      return { key: el.dataset.key, param: el.dataset.param, buttons: Array.from(el.querySelectorAll('.filter-btn')) };
    });
    var cards = Array.from(document.querySelectorAll('.shop-results .shop-card')).map(function (el) {
      var values = {};
      groups.forEach(function (g) { values[g.key] = (el.getAttribute('data-f-' + g.key) || '').split(' '); });
      return { el: el, text: normalize(el.dataset.search), values: values };
    });
    var isOn = function (b) { return b.getAttribute('aria-pressed') === 'true'; };
    var selected = function (g) { return g.buttons.filter(isOn).map(function (b) { return b.dataset.value; }); };

    var apply = function () {
      var words = normalize(input.value).split(/\s+/).filter(Boolean);
      var chosen = {};
      var active = words.length > 0;
      groups.forEach(function (g) {
        chosen[g.key] = selected(g);
        if (chosen[g.key].length) active = true;
      });
      var n = 0;
      cards.forEach(function (c) {
        // 同じグループ内は「どれか」、グループ同士と検索の言葉は「すべて」
        var show = groups.every(function (g) {
          return !chosen[g.key].length || chosen[g.key].some(function (v) { return c.values[g.key].indexOf(v) >= 0; });
        }) && words.every(function (w) { return c.text.indexOf(w) >= 0; });
        c.el.hidden = !show;
        if (show) n++;
      });
      var label = active ? cards.length + '件中 ' + n + '件' : n + '件';
      if (count.textContent !== label) count.textContent = label;
      empty.hidden = !(active && n === 0);
      // 0件のときは、案内の中のボタンだけを出す
      clearBtns.forEach(function (b) { b.hidden = !active || (n === 0 && b.classList.contains('shop-clear')); });
      ohayoLinks.forEach(function (p) {
        var ids = chosen[p.dataset.group] || [];
        p.hidden = !(ids.length === 1 && ids[0] === p.dataset.value);
      });
    };

    var stateUrl = function () {
      var parts = [];
      groups.forEach(function (g) {
        var ids = selected(g);
        if (ids.length) parts.push(g.param + '=' + ids.map(encodeURIComponent).join(','));
      });
      var q = input.value.trim();
      if (q) parts.push('q=' + encodeURIComponent(q));
      return location.pathname + (parts.length ? '?' + parts.join('&') : '');
    };
    var readUrl = function () {
      var params = new URLSearchParams(location.search);
      groups.forEach(function (g) {
        var ids = (params.get(g.param) || '').split(',');
        g.buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(ids.indexOf(b.dataset.value) >= 0)); });
      });
      input.value = params.get('q') || '';
      apply();
    };

    // 文字入力は、打ち終わりを待ってからURLに入れる。続けて打つ間は「戻る」の履歴を1つにまとめる
    var timer = null;
    var typing = false;
    var save = function (fromTyping) {
      clearTimeout(timer);
      timer = null;
      var url = stateUrl();
      if (url !== location.pathname + location.search) {
        history[fromTyping && typing ? 'replaceState' : 'pushState'](null, '', url);
        if (fromTyping) typing = true;
      }
      if (!fromTyping) typing = false;
    };
    var flush = function () {
      if (timer) save(true);
      typing = false;
    };

    input.addEventListener('input', function () {
      apply();
      clearTimeout(timer);
      timer = setTimeout(function () { save(true); }, 400);
    });
    input.addEventListener('blur', flush);
    tools.addEventListener('submit', function (e) {
      e.preventDefault();
      flush();
      input.blur(); // スマートフォンのキーボードを閉じて結果を見せる
    });
    groups.forEach(function (g) {
      g.buttons.forEach(function (b) {
        b.addEventListener('click', function () {
          flush();
          b.setAttribute('aria-pressed', String(!isOn(b)));
          apply();
          save(false);
        });
      });
    });
    clearBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        flush();
        input.value = '';
        groups.forEach(function (g) { g.buttons.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); });
        apply();
        save(false);
        count.focus(); // 押したボタンが消えるので、件数へ移動する
      });
    });
    window.addEventListener('popstate', function () {
      clearTimeout(timer);
      timer = null;
      typing = false;
      readUrl();
    });

    readUrl();
    tools.hidden = false;
  }
})();
