/* Mlivo AI – gemeinsames Script für alle Seiten (DE/EN) */
(function(){
  var lang = (document.documentElement.getAttribute('lang') || 'de').slice(0,2);

  // Alte Sprungmarken (vor dem Umbau 10/2026) auf neue Ziele umleiten
  var h = location.hash;
  var isHome = /^\/(en\/)?$/.test(location.pathname);
  if (isHome && h) {
    var archi = lang === 'en' ? '/en/architects/' : '/architekten/';
    var map = { '#cad': archi + '#mcp', '#vierd': archi + '#vierd' };
    var local = { '#start':'#ablauf', '#process':'#ablauf', '#einstieg':'#ablauf',
                  '#begleitung':'#preise', 
                  '#packages':'#agenten', '#portal':'#agenten', '#onpremise':'#agenten', '#betrieb':'#agenten', '#agents':'#agenten',
                  '#examples':'#beispiele', '#cases':'#beispiele' };
    var prefix=lang==='en'?'/en/':'/';
    var routes={'#training':lang==='en'?'/en/ai-training/':'/ki-schulungen/', '#video':lang==='en'?'/en/ai-training/#video':'/ki-schulungen/#video','#ablauf':lang==='en'?'/en/ai-agents/#ablauf':'/ki-agenten/#ablauf','#architekten':archi};
    ['#software-preise','#buero','#mlivo-plan','#mlivo-protokoll'].forEach(function(key){routes[key]=prefix+'software/'+key});
    if(routes[local[h]||h]){location.replace(routes[local[h]||h]);return}
    if (map[h]) { location.replace(map[h]); return; }
    if (local[h]) { history.replaceState(null, '', local[h]); var t = document.querySelector(local[h]); if (t) setTimeout(function(){ t.scrollIntoView(); }, 0); }
  }

  var nav = document.getElementById('nav'), progress = document.getElementById('progress');
  function onScroll(){
    var y = window.scrollY || document.documentElement.scrollTop;
    nav.classList.toggle('scrolled', y > 10);
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (progress) progress.style.width = (max > 0 ? (y / max * 100) : 0) + '%';
  }
  window.addEventListener('scroll', onScroll, {passive:true}); onScroll();

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){ if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, {threshold:0.12, rootMargin:'0px 0px -40px 0px'});
    document.querySelectorAll('.reveal').forEach(function(el){ io.observe(el); });
  } else {
    document.querySelectorAll('.reveal').forEach(function(el){ el.classList.add('in'); });
  }

})();

/* YouTube erst nach Klick laden (youtube-nocookie, DSGVO) */
(function(){
  document.querySelectorAll('.yt[data-yt]').forEach(function(box){
    var btn = box.querySelector('.yt-play');
    if (!btn) return;
    btn.addEventListener('click', function(){
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + box.getAttribute('data-yt') + '?autoplay=1&rel=0&modestbranding=1&hl=' + (document.documentElement.lang || 'de');
      f.title = btn.getAttribute('aria-label') || 'Video';
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      f.allowFullscreen = true;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      box.appendChild(f);
      box.classList.add('on');
      f.focus();
    });
  });
})();

/* Produktvideo: stumm abspielen, sobald es sichtbar ist; anhalten, wenn es den Bildschirm verlässt */
(function(){
  var vids = document.querySelectorAll('video[data-autoplay]');
  if (!vids.length || !('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(e){
      var v = e.target;
      if (e.isIntersecting && e.intersectionRatio >= 0.5) {
        if (v.ended) return;
        v.muted = true;
        var p = v.play(); if (p && p.catch) p.catch(function(){});
      } else if (!v.paused) { v.pause(); }
    });
  }, { threshold: [0, 0.5] });
  vids.forEach(function(v){ io.observe(v); });
})();
