/* Webooker: pagination, contents panel, font controls, shareable position.
   Optional: add to <head> for best mobile rendering:
   <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"> */
(() => {
  // ---- Settings -------------------------------------------------------
  const BLOCKS    = 'p,h1,h2,h3,h4,h5,h6,pre,blockquote,li,table,hr,div,img';
  const PAGE_SIZE = 4000;                       // approx. characters per page
  const FONTS     = ['Georgia, "Times New Roman", serif', 'system-ui, sans-serif'];
  const MIN_PX = 12, MAX_PX = 40;

  // ---- Split the book into pages --------------------------------------
  // "Blocks" are the innermost text elements; a page is a run of blocks.
  const blocks = [...document.body.querySelectorAll(BLOCKS)].filter(el =>
    !el.querySelector(BLOCKS) && (el.textContent.trim() || /^(IMG|HR)$/.test(el.tagName)));

  const pages = [[]];
  let size = 0;
  blocks.forEach((el, i) => {
    const startsChapter = /^H[12]$/.test(el.tagName);
    const full = size > PAGE_SIZE || (startsChapter && size > PAGE_SIZE / 3);
    if (full && pages.at(-1).length) { pages.push([]); size = 0; }
    pages.at(-1).push(i);
    el.dataset.page = pages.length - 1;
    el.classList.add('rd');
    size += el.textContent.length;
  });

  // ---- Preferences (remembered between visits) ------------------------
  const prefs = { size: 18, font: 0 };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('reader-prefs'))); } catch {}
  const savePrefs = () => {
    try { localStorage.setItem('reader-prefs', JSON.stringify(prefs)); } catch {}
  };

  // ---- Styles and controls --------------------------------------------
  if (!document.querySelector('meta[name=viewport]')) {
    document.head.insertAdjacentHTML('beforeend',
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
  }
  document.head.insertAdjacentHTML('beforeend', `<style>
    :root { --bg:#fff; --fg:#1a1a1a; --link:#0645ad; --line:#ddd; color-scheme: light dark; }
    @media (prefers-color-scheme: dark) {
      :root { --bg:#121212; --fg:#ddd; --link:#8ab4f8; --line:#333; }
    }
    html { background: var(--bg); }
    body { background: var(--bg) !important; font-size: var(--size) !important; line-height: 1.6;
           max-width: 42em; margin: 0 auto !important; padding: 12px 14px 70px !important; }
    .rd[hidden] { display: none !important; }
    .rd, .rd * { color: var(--fg) !important; }
    .rd a, .rd a * { color: var(--link) !important; }
    .rd:not(pre), .rd:not(pre) * { font-family: var(--font) !important; }

    #reader-bar { position: fixed; inset: auto 0 0 0; z-index: 9999; display: flex; flex-wrap: wrap;
                  gap: 6px; justify-content: center; align-items: center; background: #222; color: #fff;
                  padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px)); font: 16px sans-serif; }
    #reader-bar button { font-size: 17px; padding: 6px 11px; border: 0; border-radius: 6px;
                         background: #555; color: #fff; }
    #reader-bar input { width: 56px; font-size: 16px; padding: 6px; text-align: center; }
    #reader-toc { position: fixed; top: 0; bottom: 52px; left: 0; width: min(90vw, 380px);
                  overflow: auto; z-index: 9998; background: var(--bg); border-right: 1px solid var(--line);
                  font: 15px sans-serif; }
    #reader-toc a { display: block; padding: 9px 12px; border-bottom: 1px solid var(--line);
                    color: var(--fg); text-decoration: none; }
  </style>`);

  const bar = document.createElement('div');
  bar.id = 'reader-bar';
  bar.innerHTML = `
    <button data-action="toc">☰</button>
    <button data-action="prev">‹</button>
    <input type="number" min="1">
    <span>/ ${pages.length}</span>
    <button data-action="next">›</button>
    <button data-action="smaller">A−</button>
    <button data-action="bigger">A+</button>
    <button data-action="font">Aa</button>`;
  const pageInput = bar.querySelector('input');

  const toc = document.createElement('div');
  toc.id = 'reader-toc';
  toc.hidden = true;
  blocks.forEach((el, i) => {
    if (!/^H[1-3]$/.test(el.tagName)) return;
    const link = document.createElement('a');
    link.href = '#L' + i;                       // handled by route() below
    link.textContent = el.textContent.trim().replace(/\s+/g, ' ').slice(0, 80);
    link.style.paddingLeft = 12 + (el.tagName[1] - 1) * 14 + 'px';
    toc.append(link);
  });
  document.body.append(toc, bar);

  // ---- Navigation ------------------------------------------------------
  let current = 0;

  const showPage = n => {
    current = n;
    pageInput.value = n + 1;
    blocks.forEach(el => el.hidden = el.dataset.page != n);
  };

  const topBlock = () =>                        // first block still on screen
    pages[current].find(i => blocks[i].getBoundingClientRect().bottom > 8);

  const goToBlock = i => {
    i = Math.max(0, Math.min(blocks.length - 1, i));
    showPage(+blocks[i].dataset.page);
    blocks[i].scrollIntoView();
    history.replaceState(null, '', '#L' + i);   // the shareable position
  };

  const goToPage = n => {
    if (n < 0 || n >= pages.length) return;
    goToBlock(pages[n][0]);
    scrollTo(0, 0);
  };

  // Which block does a hash like #L120 or #chapter-5 point at?
  const blockForHash = hash => {
    const id = decodeURIComponent(hash.slice(1));
    const num = /^L(\d+)$/.exec(id);
    if (num) return +num[1];
    const target = document.getElementById(id) || document.getElementsByName(id)[0];
    return target ? blocks.findIndex(b => b.contains(target) || target.contains(b) ||
      target.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) : -1;
  };

  const route = () => {
    const i = blockForHash(location.hash);
    if (i >= 0 && i < blocks.length) goToBlock(i);
  };

  // ---- Appearance ------------------------------------------------------
  const applyPrefs = () => {
    const anchor = blocks[topBlock()];          // keep reading position when resizing
    document.documentElement.style.setProperty('--size', prefs.size + 'px');
    document.documentElement.style.setProperty('--font', FONTS[prefs.font]);
    savePrefs();
    anchor?.scrollIntoView();
  };

  const actions = {
    toc:     () => toc.hidden = !toc.hidden,
    prev:    () => goToPage(current - 1),
    next:    () => goToPage(current + 1),
    smaller: () => { prefs.size = Math.max(MIN_PX, prefs.size - 2); applyPrefs(); },
    bigger:  () => { prefs.size = Math.min(MAX_PX, prefs.size + 2); applyPrefs(); },
    font:    () => { prefs.font = 1 - prefs.font; applyPrefs(); },
  };

  // ---- Events ------------------------------------------------------------
  bar.addEventListener('click', e => actions[e.target.dataset.action]?.());
  toc.addEventListener('click', () => toc.hidden = true);
  pageInput.addEventListener('change', () => goToPage((+pageInput.value || 1) - 1));
  addEventListener('hashchange', route);        // contents links, in-book links, shared links
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') goToPage(current + 1);
    if (e.key === 'ArrowLeft')  goToPage(current - 1);
  });

  let timer;
  addEventListener('scroll', () => {            // keep the URL in step with what's on screen
    clearTimeout(timer);
    timer = setTimeout(() => {
      const i = topBlock();
      if (i != null) history.replaceState(null, '', '#L' + i);
    }, 200);
  });

  // ---- Start -----------------------------------------------------------
  showPage(0);
  applyPrefs();
  route();
})();
