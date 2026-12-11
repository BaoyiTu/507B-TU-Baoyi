/* ============================================================
   Shared behaviour: curtain page transition + floating shapes + reveals
   ============================================================ */
(function(){
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- 幕布过场 ---- */
  var curtainMark = document.querySelector('.curtain__mark');

  function setCover(on){
    document.body.classList.toggle('is-covered', on);
  }

  // 页面载入：先覆盖，再滑开
  setCover(true);
  window.addEventListener('DOMContentLoaded', function(){
    setTimeout(function(){ setCover(false); }, reduce ? 0 : 120);
  });
  // 若脚本在 DOM 之后执行，DOMContentLoaded 已过，立即开
  if(document.readyState !== 'loading'){
    setTimeout(function(){ setCover(false); }, reduce ? 0 : 120);
  }

  // 带 data-nav 的链接：幕布滑入 → 跳转
  document.querySelectorAll('[data-nav]').forEach(function(el){
    el.addEventListener('click', function(e){
      var href = el.getAttribute('href');
      if(!href || href.charAt(0) === '#') return;
      e.preventDefault();
      if(curtainMark) curtainMark.textContent = el.getAttribute('data-label') || 'BAOYI TU';
      setCover(true);
      setTimeout(function(){ window.location.href = href; }, reduce ? 0 : 590);
    });
  });

  // 浏览器后退/前进时也要有覆盖态
  window.addEventListener('pageshow', function(e){
    if(e.persisted) setCover(false);
  });

  /* ---- 漂浮图案：生成随机分布 ---- */
  var layer = document.querySelector('.floaters');
  if(layer && !reduce){
    var colors = ['#fec5ce','#f8819b','#dc9942','#734025'];
    var shapes = ['star','ring','diamond','plus','blob'];
    var count = window.innerWidth < 620 ? 9 : 16;
    var height = Math.max(document.body.scrollHeight, 1400);
    for(var i=0;i<count;i++){
      var s = document.createElement('i');
      var shape = shapes[i % shapes.length];
      s.className = 'float-shape ' + shape;
      var size = 26 + Math.random()*66;
      s.style.width = size + 'px';
      s.style.height = size + 'px';
      s.style.left = (4 + Math.random()*88) + '%';
      s.style.top = (Math.random()*height) + 'px';
      s.style.setProperty('--c', colors[i % colors.length]);
      if(!s.classList.contains('ring')) s.style.background = colors[i % colors.length];
      s.style.setProperty('--dur', (7 + Math.random()*7).toFixed(1) + 's');
      s.style.setProperty('--delay', (-Math.random()*6).toFixed(1) + 's');
      s.style.setProperty('--dx', ((Math.random()-0.5)*36).toFixed(0) + 'px');
      s.style.setProperty('--dy', (-18 - Math.random()*34).toFixed(0) + 'px');
      s.style.setProperty('--r0', (-14 + Math.random()*10).toFixed(0) + 'deg');
      s.style.setProperty('--r1', (6 + Math.random()*16).toFixed(0) + 'deg');
      s.style.opacity = (0.28 + Math.random()*0.36).toFixed(2);
      layer.appendChild(s);
    }
  }

  /* ---- 滚动入场 ---- */
  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(en){
      if(en.isIntersecting){ en.target.classList.add('in'); io.unobserve(en.target); }
    });
  },{threshold:.12,rootMargin:'0px 0px -40px 0px'});
  document.querySelectorAll('.reveal').forEach(function(el){ io.observe(el); });

  /* ---- 技能条 ---- */
  var sio = new IntersectionObserver(function(entries){
    entries.forEach(function(en){
      if(en.isIntersecting){
        en.target.querySelectorAll('.sk-fill').forEach(function(f,i){
          setTimeout(function(){ f.style.width = f.getAttribute('data-w') + '%'; }, reduce ? 0 : i*110);
        });
        sio.unobserve(en.target);
      }
    });
  },{threshold:.25});
  document.querySelectorAll('.cv-skills').forEach(function(el){ sio.observe(el); });

  /* ---- 顶栏滚动态 ---- */
  var nav = document.querySelector('.site-nav');
  function onScroll(){ if(nav) nav.classList.toggle('scrolled', window.scrollY > 40); }
  window.addEventListener('scroll', onScroll, {passive:true});
  onScroll();

  /* ---- iframe 加载后隐藏 loading ---- */
  document.querySelectorAll('iframe[data-loading]').forEach(function(f){
    f.addEventListener('load', function(){
      var box = f.parentElement.querySelector('.frame-loading');
      if(box) box.style.display = 'none';
    });
  });
})();
