/* SPDX-License-Identifier: GPL-3.0-only */
/* A single UI, with Portuguese source text and an English message catalog. */
(function () {
  'use strict';
  const url = new URL(location.href);
  const en = url.searchParams.get('lang') === 'en';
  const locale = en ? 'en' : 'pt-BR';
  const catalog = window.Stage37English || {};
  const t = (pt, english) => en ? english : pt;
  const lookup = (pt) => en && Object.hasOwn(catalog, pt) ? catalog[pt] : pt;

  function errorText(error) {
    const text = error.message;
    if (!en) return text;
    const prefixes = [
      ['SF2 incompleto: falta ', 'Incomplete SF2: missing '],
      ['placa desconhecida: ', 'unknown board: '],
      ['identidade invalida: ', 'invalid identity: '],
    ];
    for (const [pt, english] of prefixes) {
      if (text.startsWith(pt)) return english + text.slice(pt.length);
    }
    let size = /^o firmware com os timbres tem (\d+) bytes; cabem (\d+)$/.exec(text);
    if (size) return `firmware with sounds uses ${size[1]} bytes; limit: ${size[2]}`;
    size = /^os timbres têm (\d+) bytes e nesta combinação cabem (\d+)$/.exec(text);
    if (size) return `sounds use ${size[1]} bytes; limit for this combination: ${size[2]}`;
    return lookup(text);
  }

  document.documentElement.lang = locale;
  for (const link of document.querySelectorAll('[data-language]')) {
    const target = new URL(url);
    if (link.dataset.language === 'en') target.searchParams.set('lang', 'en');
    else target.searchParams.delete('lang');
    const sync = () => { target.hash = location.hash; link.href = target.href; };
    sync();
    window.addEventListener('hashchange', sync);
    if (link.dataset.language === locale) link.setAttribute('aria-current', 'true');
  }

  // Translate existing nodes, not markup: all IDs, controls, and links stay intact.
  if (en) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => node.parentElement.closest('script, style, body [lang]')
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    for (let node; (node = walker.nextNode());) {
      const pt = node.data.trim();
      if (pt) node.data = node.data.replace(pt, lookup(pt));
    }
    document.title = lookup(document.title);
    for (const el of document.querySelectorAll('[placeholder], [title], [aria-label]')) {
      for (const attr of ['placeholder', 'title', 'aria-label']) {
        if (el.hasAttribute(attr)) el.setAttribute(attr, lookup(el.getAttribute(attr)));
      }
    }
  }
  window.Stage37Language = { en, locale, t, lookup, errorText };
})();
