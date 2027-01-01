// SPDX-License-Identifier: GPL-3.0-only
/* Stage 37: o video da abertura, um para cada lingua do site. Ate a pessoa clicar so existe a capa (arquivo daqui mesmo);
 * o YouTube so carrega depois do clique. Trocar a lingua volta para a capa da outra versao. */
(function () {
  'use strict';
  const VIDEOS = { pt: ['lk7jEVl5mbc', 'Assistir ao vídeo do Stage 37'], en: ['KnJ0wbgE0yU', 'Watch the Stage 37 video'] };
  const caixa = document.getElementById('video');
  let atual = '';
  function capa() {
    const l = document.documentElement.lang === 'en' ? 'en' : 'pt';
    if (l === atual) return;
    atual = l;
    const [id, nome] = VIDEOS[l], b = document.createElement('button'), im = new Image();
    b.setAttribute('aria-label', nome);
    im.src = 'video-' + l + '.jpg?v=1'; im.alt = ''; im.width = 1280; im.height = 720;
    b.append(im, document.createElement('i'));
    b.onclick = () => {
      const f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0';
      f.title = nome; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      caixa.replaceChildren(f);
    };
    caixa.replaceChildren(b);
  }
  capa();
  new MutationObserver(capa).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  /* saiu do Inicio com o video tocando: para o som, para nao brigar com os timbres */
  addEventListener('hashchange', () => { if ((location.hash || '#inicio') !== '#inicio' && caixa.querySelector('iframe')) { atual = ''; capa(); } });
})();
