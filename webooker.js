/* Book reader: pagination, contents panel, font controls, shareable position.
   Load with: <script src="webooker.js" defer></script> */
(() => {
  // ---- Settings -------------------------------------------------------
  const BLOCKS    = 'p,h1,h2,h3,h4,h5,h6,pre,blockquote,li,table,hr,div,img';
  const PAGE_SIZE = 2000;                       // approx. characters per page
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
  const prefs = { size: 18, font: 0, theme: null };   // theme: null = follow the system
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
    :root[data-theme=light] { color-scheme: light; }
    @media (prefers-color-scheme: dark) {
      :root:not([data-theme=light]) { --bg:#121212; --fg:#ddd; --link:#8ab4f8; --line:#333; }
    }
    :root[data-theme=dark] { --bg:#121212; --fg:#ddd; --link:#8ab4f8; --line:#333; color-scheme: dark; }
    html { background: var(--bg); }
    body { background: var(--bg) !important; font-size: var(--size) !important; line-height: 1.6;
           font-family: var(--font) !important;
           max-width: 78ch !important;                  /* three alphabets (3 x 26) per line */
           margin: 0 auto !important; padding: 12px 14px 70px !important; }
    @media (min-width: 5in) {                           /* healthy side margins on wider screens */
      body { padding-left: clamp(24px, 6vw, 64px) !important;
             padding-right: clamp(24px, 6vw, 64px) !important; }
    }
    .rd[hidden] { display: none !important; }
    .rd, .rd * { color: var(--fg) !important; }
    .rd a, .rd a * { color: var(--link) !important; }
    .rd:not(pre), .rd:not(pre) * { font-family: var(--font) !important; }

    #reader-bar { position: fixed; inset: auto 0 0 0; z-index: 9999; display: flex;
                  gap: 8px; align-items: stretch; background: #222; color: #fff;
                  padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px)); font: 16px sans-serif; }
    #reader-bar button, #reader-toc button {
                  font-size: 17px; padding: 8px 11px; border: 0; border-radius: 6px;
                  background: #555; color: #fff; }
    #reader-bar button { flex: 1 1 0; padding: 10px 0; }      /* wider buttons */
    #reader-bar button[data-action=next] { flex: 2 1 0; }     /* widest: next page */
    #reader-bar button[data-action=prev], #reader-bar button[data-action=next] {
                  display: flex; align-items: center; justify-content: center;
                  font-size: 30px; padding: 4px 0; }
    #reader-bar .arrow { display: block; line-height: 1; }

    #reader-toc { position: fixed; top: 0; bottom: 52px; left: 0; width: min(90vw, 380px);
                  display: flex; flex-direction: column;          /* links on top, tools at bottom */
                  z-index: 9998; background: var(--bg); border-right: 1px solid var(--line);
                  font: 15px sans-serif; }
    #reader-toc[hidden] { display: none; }
    #reader-links { flex: 1 1 auto; min-height: 0; overflow: auto; }   /* only this part scrolls */
    #reader-tools { flex: none; display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
                    padding: 10px 12px; background: var(--bg);
                    border-top: 1px solid var(--line); color: var(--fg); }
    #reader-bar button:focus-visible, #reader-toc button:focus-visible,
    #reader-toc a:focus-visible, #reader-tools input:focus-visible {
                    outline: 3px solid #8ab4f8; outline-offset: 2px; }
    #reader-tools input { width: 56px; font-size: 16px; padding: 6px; text-align: center; }
    #reader-toc a { display: block; padding: 9px 12px; border-bottom: 1px solid var(--line);
                    color: var(--fg); text-decoration: none; }
  </style>`);

  const bar = document.createElement('div');
  bar.id = 'reader-bar';
  bar.innerHTML = `
    <button data-action="toc" aria-label="Open contents" aria-expanded="false"
            aria-controls="reader-toc">☰</button>
    <button data-action="prev" aria-label="Previous page"><span class="arrow">←</span></button>
    <button data-action="next" aria-label="Next page"><span class="arrow">→</span></button>`;
  const tocBtn = bar.querySelector('[data-action=toc]');

  const toc = document.createElement('div');
  toc.id = 'reader-toc';
  toc.hidden = true;
  toc.innerHTML = `
    <div id="reader-links"></div>
    <div id="reader-tools">
      <button data-action="smaller" aria-label="Smaller text">−</button>
      <button data-action="bigger" aria-label="Larger text">+</button>
      <button data-action="font" aria-label="Change font">A</button>
      <button data-action="theme" aria-label="Toggle dark mode" aria-pressed="false">☾</button>
      <label style="margin-left:auto" for="reader-page">Page</label>
      <input id="reader-page" type="number" min="1">
      <span>/ ${pages.length}</span>
    </div>`;
  const pageInput = toc.querySelector('input');
  const links = toc.querySelector('#reader-links');
  const themeBtn = toc.querySelector('[data-action=theme]');

  blocks.forEach((el, i) => {
    if (!/^H[1-3]$/.test(el.tagName)) return;
    const link = document.createElement('a');
    link.href = '#L' + i;                       // handled by route() below
    link.textContent = el.textContent.trim().replace(/\s+/g, ' ').slice(0, 80);
    link.style.paddingLeft = 12 + (el.tagName[1] - 1) * 14 + 'px';
    links.append(link);
  });
  document.body.append(toc, bar);

  // Arrow glyphs sit at different heights in different fonts, so measure the
  // arrow as drawn and nudge it until its ink is exactly centred in the button.
  const centerArrows = () => {
    const ctx = document.createElement('canvas').getContext('2d');
    bar.querySelectorAll('.arrow').forEach(el => {
      const cs = getComputedStyle(el);
      ctx.font = `${cs.fontSize} ${cs.fontFamily}`;
      const m = ctx.measureText(el.textContent);
      if (m.fontBoundingBoxAscent == null || m.actualBoundingBoxAscent == null) return;
      const box = el.getBoundingClientRect().height;               // one line, line-height 1
      const baseline = (box - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2
                       + m.fontBoundingBoxAscent;
      const inkMid = baseline - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      el.style.transform = `translateY(${(box / 2 - inkMid).toFixed(2)}px)`;
    });
  };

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
  const isDark = () => (prefs.theme ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';

  const applyPrefs = () => {
    const anchor = blocks[topBlock()];          // keep reading position when resizing
    const root = document.documentElement;
    if (prefs.theme) root.dataset.theme = prefs.theme; else delete root.dataset.theme;
    themeBtn.setAttribute('aria-pressed', String(isDark()));
    document.documentElement.style.setProperty('--size', prefs.size + 'px');
    document.documentElement.style.setProperty('--font', FONTS[prefs.font]);
    savePrefs();
    anchor?.scrollIntoView();
  };

  // The ☰ button stays in the bar (the panel sits above it) and becomes a ✕ close button.
  const setToc = open => {
    toc.hidden = !open;
    if (open) toc.style.bottom = bar.offsetHeight + 'px';
    tocBtn.textContent = open ? '✕' : '☰';
    tocBtn.setAttribute('aria-expanded', String(open));
    tocBtn.setAttribute('aria-label', open ? 'Close contents' : 'Open contents');
  };

  const actions = {
    toc:     () => setToc(toc.hidden),
    prev:    () => goToPage(current - 1),
    next:    () => goToPage(current + 1),
    smaller: () => { prefs.size = Math.max(MIN_PX, prefs.size - 2); applyPrefs(); },
    bigger:  () => { prefs.size = Math.min(MAX_PX, prefs.size + 2); applyPrefs(); },
    font:    () => { prefs.font = 1 - prefs.font; applyPrefs(); },
    theme:   () => { prefs.theme = isDark() ? 'light' : 'dark'; applyPrefs(); },
  };

  // ---- Events ------------------------------------------------------------
  const onButton = e => actions[e.target.closest('[data-action]')?.dataset.action]?.();
  bar.addEventListener('click', onButton);
  toc.addEventListener('click', e => {
    onButton(e);
    if (e.target.closest('a')) setToc(false);       // choosing a chapter closes the panel
  });
  pageInput.addEventListener('change', () => {
    goToPage((+pageInput.value || 1) - 1);
    setToc(false);
  });

  // Tapping or clicking anywhere outside the panel closes it
  // (the ☰/✕ button handles its own toggling).
  document.addEventListener('click', e => {
    if (!toc.hidden && !toc.contains(e.target) && !e.target.closest('[data-action=toc]')) {
      setToc(false);
    }
  });

  addEventListener('hashchange', route);        // contents links, in-book links, shared links
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !toc.hidden) { setToc(false); tocBtn.focus(); return; }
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
  centerArrows();
  document.fonts?.ready.then(centerArrows);
  showPage(0);
  applyPrefs();
  route();
})();
