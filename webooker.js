/* Webooker (plain): splits a long page into pages, with a contents popover,
   text controls and a shareable reading position. Uses browser defaults for styling.
   Load with: <script src="webooker.js" defer></script> */
(() => {
  // ---- Settings -------------------------------------------------------
  const BLOCK_TAGS = 'p,h1,h2,h3,h4,h5,h6,pre,blockquote,li,table,hr,div,img';
  const CHARACTERS_PER_PAGE = 2000;
  const FONT_FAMILIES = ['Georgia, "Times New Roman", serif', 'system-ui, sans-serif'];
  const MIN_FONT_PX = 12, MAX_FONT_PX = 40;

  // ---- Split the book into pages --------------------------------------
  // A "block" is an innermost text element; a page is a run of blocks.
  const blocks = [...document.body.querySelectorAll(BLOCK_TAGS)].filter(block =>
    !block.querySelector(BLOCK_TAGS) &&
    (block.textContent.trim() || /^(IMG|HR)$/.test(block.tagName)));

  const pages = [[]];                           // each page lists its block indexes
  let charactersOnPage = 0;
  blocks.forEach((block, blockIndex) => {
    const startsChapter = /^H[12]$/.test(block.tagName);
    const pageIsFull = charactersOnPage > CHARACTERS_PER_PAGE ||
      (startsChapter && charactersOnPage > CHARACTERS_PER_PAGE / 3);
    if (pageIsFull && pages.at(-1).length) { pages.push([]); charactersOnPage = 0; }
    pages.at(-1).push(blockIndex);
    block.dataset.page = pages.length - 1;
    charactersOnPage += block.textContent.length;
  });

  // ---- Preferences (remembered between visits) ------------------------
  const prefs = { size: 18, font: 0, colorScheme: null };   // null follows the device
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('reader-prefs'))); } catch {}
  const savePrefs = () => {
    try { localStorage.setItem('reader-prefs', JSON.stringify(prefs)); } catch {}
  };

  // ---- Page styles: only what the browser cannot do by default ---------
  if (!document.querySelector('meta[name=viewport]')) {
    document.head.insertAdjacentHTML('beforeend',
      '<meta name="viewport" content="width=device-width, initial-scale=1">');
  }
  document.head.insertAdjacentHTML('beforeend', `<style>
    [hidden] { display: none !important; }
    body { max-width: 78ch; margin: auto; padding: 0 1rem; line-height: 1.6; }
    @media (min-width: 5in) { body { padding-inline: clamp(24px, 6vw, 64px); } }

    #reader-nav { display: flex; gap: .5em; margin: 2em 0 5rem; }   /* clear of the Safari toolbar */
    #reader-nav button { flex: 1; font-size: 1.8em; }
    #reader-nav [data-action=next] { flex: 2; }

    /* The popover opens just above its toggle button, so the button stays visible. */
    #reader-contents { position-area: top; position-try-fallbacks: flip-block;
                       inset: auto; margin: 0; width: min(90vw, 24rem); max-height: 60vh; }
    #reader-contents a { display: block; padding: .5em; }
  </style>`);

  // ---- Controls ---------------------------------------------------------
  const tools = document.createElement('div');          // top of the book, in the page flow
  tools.innerHTML = `
    <button data-action="smaller" aria-label="Smaller text">−</button>
    <button data-action="bigger" aria-label="Larger text">+</button>
    <button data-action="font" aria-label="Change font">A</button>
    <button data-action="theme" aria-label="Toggle dark mode" aria-pressed="false">☾</button>
    <label>Page <input type="number" min="1" style="width: 4em"> / ${pages.length}</label>`;
  const pageNumberInput = tools.querySelector('input');
  const themeButton = tools.querySelector('[data-action=theme]');

  const nav = document.createElement('div');            // bottom of the book, in the page flow
  nav.id = 'reader-nav';
  nav.innerHTML = `
    <button data-action="prev" aria-label="Previous page">←</button>
    <button popovertarget="reader-contents" aria-label="Open contents">☰</button>
    <button data-action="next" aria-label="Next page">→</button>`;
  const contentsToggle = nav.querySelector('[popovertarget]');

  // The one floating element. The browser's popover handles outside taps,
  // Escape, and returning focus to the toggle button.
  const contentsPanel = document.createElement('div');
  contentsPanel.id = 'reader-contents';
  contentsPanel.popover = 'auto';

  blocks.forEach((block, blockIndex) => {
    if (!/^H[1-3]$/.test(block.tagName)) return;
    const link = document.createElement('a');
    link.href = '#L' + blockIndex;              // handled by showBlockFromHash below
    link.textContent = block.textContent.trim().replace(/\s+/g, ' ').slice(0, 80);
    link.style.marginLeft = (block.tagName[1] - 1) + 'em';
    contentsPanel.append(link);
  });
  document.body.prepend(tools);
  document.body.append(nav, contentsPanel);

  // ---- Navigation ------------------------------------------------------
  let currentPage = 0;

  const showPage = pageIndex => {
    currentPage = pageIndex;
    pageNumberInput.value = pageIndex + 1;
    blocks.forEach(block => block.hidden = block.dataset.page != pageIndex);
  };

  const firstVisibleBlockIndex = () =>
    pages[currentPage].find(blockIndex => blocks[blockIndex].getBoundingClientRect().bottom > 8);

  const goToBlock = blockIndex => {
    blockIndex = Math.max(0, Math.min(blocks.length - 1, blockIndex));
    showPage(+blocks[blockIndex].dataset.page);
    blocks[blockIndex].scrollIntoView();
    history.replaceState(null, '', '#L' + blockIndex);   // the shareable position
  };

  const goToPage = pageIndex => {
    if (pageIndex < 0 || pageIndex >= pages.length) return;
    goToBlock(pages[pageIndex][0]);
    scrollTo(0, 0);
  };

  // A hash is either #L120 (block number) or the id/name of an element in the book.
  const blockIndexForHash = hash => {
    const id = decodeURIComponent(hash.slice(1));
    const blockNumber = /^L(\d+)$/.exec(id);
    if (blockNumber) return +blockNumber[1];
    const target = document.getElementById(id) || document.getElementsByName(id)[0];
    return target ? blocks.findIndex(block => block.contains(target) || target.contains(block) ||
      target.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING) : -1;
  };

  const showBlockFromHash = () => {
    const blockIndex = blockIndexForHash(location.hash);
    if (blockIndex >= 0 && blockIndex < blocks.length) goToBlock(blockIndex);
  };

  // ---- Appearance ------------------------------------------------------
  const showingDarkTheme = () => prefs.colorScheme
    ? prefs.colorScheme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;

  const applyPrefs = () => {
    const blockToKeepInView = blocks[firstVisibleBlockIndex()];
    document.body.style.fontSize = prefs.size + 'px';
    document.body.style.fontFamily = FONT_FAMILIES[prefs.font];
    document.documentElement.style.colorScheme = prefs.colorScheme || 'light dark';
    themeButton.setAttribute('aria-pressed', String(showingDarkTheme()));
    savePrefs();
    blockToKeepInView?.scrollIntoView();
  };

  const buttonActions = {
    prev:    () => goToPage(currentPage - 1),
    next:    () => goToPage(currentPage + 1),
    smaller: () => { prefs.size = Math.max(MIN_FONT_PX, prefs.size - 2); applyPrefs(); },
    bigger:  () => { prefs.size = Math.min(MAX_FONT_PX, prefs.size + 2); applyPrefs(); },
    font:    () => { prefs.font = 1 - prefs.font; applyPrefs(); },
    theme:   () => { prefs.colorScheme = showingDarkTheme() ? 'light' : 'dark'; applyPrefs(); },
  };

  // ---- Events ------------------------------------------------------------
  const runButtonAction = event =>
    buttonActions[event.target.closest('[data-action]')?.dataset.action]?.();

  tools.addEventListener('click', runButtonAction);
  nav.addEventListener('click', runButtonAction);
  pageNumberInput.addEventListener('change', () => goToPage((+pageNumberInput.value || 1) - 1));

  contentsPanel.addEventListener('click', event => {
    if (event.target.closest('a')) contentsPanel.hidePopover();   // chapter chosen
  });
  contentsPanel.addEventListener('toggle', event => {
    const isOpen = event.newState === 'open';
    contentsToggle.textContent = isOpen ? '✕' : '☰';
    contentsToggle.setAttribute('aria-label', isOpen ? 'Close contents' : 'Open contents');
  });

  addEventListener('hashchange', showBlockFromHash);   // contents links, in-book links, shared links
  addEventListener('keydown', event => {
    if (event.target.tagName === 'INPUT') return;
    if (event.key === 'ArrowRight') goToPage(currentPage + 1);
    if (event.key === 'ArrowLeft')  goToPage(currentPage - 1);
  });

  let scrollSaveTimer;
  addEventListener('scroll', () => {            // keep the URL in step with what's on screen
    clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(() => {
      const blockIndex = firstVisibleBlockIndex();
      if (blockIndex != null) history.replaceState(null, '', '#L' + blockIndex);
    }, 200);
  });

  // ---- Start -----------------------------------------------------------
  showPage(0);
  applyPrefs();
  showBlockFromHash();
})();
