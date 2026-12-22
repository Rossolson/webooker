/* Webooker: turns a long page into screen-sized pages, with a contents popover,
   text controls and a shareable reading position.
   Pages are CSS columns: the browser breaks the text into lines and pages, so a
   larger font simply produces more pages.
   Load with: <script src="webooker.js" defer></script> */
(() => {
  // ---- Settings -------------------------------------------------------
  const BLOCK_TAGS = 'p,h1,h2,h3,h4,h5,h6,pre,blockquote,li,table,hr,div,img';
  const FONT_FAMILIES = ['Georgia, "Times New Roman", serif', 'system-ui, sans-serif'];
  const MIN_FONT_PX = 12, MAX_FONT_PX = 40;

  // A "block" is an innermost text element; blocks are used for the contents and
  // for remembering where the reader is.
  const blocks = [...document.body.querySelectorAll(BLOCK_TAGS)].filter(block =>
    !block.querySelector(BLOCK_TAGS) &&
    (block.textContent.trim() || /^(IMG|HR)$/.test(block.tagName)));

  // ---- Preferences (remembered between visits) ------------------------
  const prefs = { size: 18, font: 0, colorScheme: null };   // null follows the device
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('reader-prefs'))); } catch {}
  const savePrefs = () => {
    try { localStorage.setItem('reader-prefs', JSON.stringify(prefs)); } catch {}
  };

  // ---- Styles: only what the browser cannot do by default ---------------
  if (!document.querySelector('meta[name=viewport]')) {
    document.head.insertAdjacentHTML('beforeend',
      '<meta name="viewport" content="width=device-width, initial-scale=1">');
  }
  document.head.insertAdjacentHTML('beforeend', `<style>
    body { margin: 0; overflow: hidden; }
    #reader { box-sizing: border-box; height: 100vh; height: 100svh;
              display: flex; flex-direction: column; padding-inline: 1rem; }
    @media (min-width: 5in) { #reader { padding-inline: clamp(24px, 6vw, 64px); } }

    /* Each group is its own flex box, so its buttons never split across lines. */
    #reader-tools { display: flex; flex-wrap: wrap; gap: .5rem; padding-block: .5rem; }
    #reader-tools > * { display: flex; align-items: center; gap: .5rem; }
    #reader-tools button, #reader-nav button { min-width: 3rem; min-height: 3rem; font-size: 1.5rem; }
    #reader-tools input { box-sizing: border-box; width: 5rem; min-height: 3rem; font-size: 1.5rem; }

    /* One page is one column; the page area fills the space between tools and nav. */
    #reader-pages { flex: 1; min-height: 0; width: 100%; max-width: 78ch; margin-inline: auto;
                    overflow: hidden; column-gap: 0; column-fill: auto; line-height: 1.6; }
    #reader-pages > :first-child { margin-top: 0; }
    #reader-pages :is(h1, h2, h3, h4, h5, h6) { break-after: avoid; }
    #reader-pages img { max-width: 100%; }

    #reader-nav { display: flex; gap: .5rem; padding: .5rem 0 5rem; }  /* clear of Safari's toolbar */
    #reader-nav button { flex: 1; font-size: 1.8rem; }
    #reader-nav [data-action=next] { flex: 2; }

    /* The popover opens just above its toggle button, so the button stays visible. */
    #reader-contents { position-area: top; position-try-fallbacks: flip-block;
                       inset: auto; margin: 0; width: min(90vw, 24rem); max-height: 60vh; }
    #reader-contents a { display: block; padding: .5em; }
  </style>`);

  // ---- Build the reader: tools, pages, nav ------------------------------
  const bookPages = document.createElement('div');
  bookPages.id = 'reader-pages';
  bookPages.append(...document.body.childNodes);        // the whole book moves into the columns

  const tools = document.createElement('div');
  tools.id = 'reader-tools';
  tools.innerHTML = `
    <div>
      <button data-action="smaller" aria-label="Smaller text">−</button>
      <button data-action="bigger" aria-label="Larger text">+</button>
    </div>
    <div>
      <button data-action="font" aria-label="Change font">A</button>
      <button data-action="theme" aria-label="Toggle dark mode" aria-pressed="false">☾</button>
    </div>
    <label>Page <input type="number" min="1"> <span></span></label>`;
  const pageNumberInput = tools.querySelector('input');
  const pageCountLabel = tools.querySelector('span');
  const themeButton = tools.querySelector('[data-action=theme]');

  const nav = document.createElement('div');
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
    link.href = '#L' + blockIndex;
    link.dataset.block = blockIndex;
    link.textContent = block.textContent.trim().replace(/\s+/g, ' ').slice(0, 80);
    link.style.marginLeft = (block.tagName[1] - 1) + 'em';
    contentsPanel.append(link);
  });

  const reader = document.createElement('div');
  reader.id = 'reader';
  reader.append(tools, bookPages, nav);
  document.body.append(reader, contentsPanel);

  // ---- Pages -----------------------------------------------------------
  let pageWidth = 1;
  let pageCount = 1;
  let currentPage = 0;
  let anchorBlockIndex = 0;     // first block on the page the reader chose; survives re-flows

  // Make each column exactly as wide as the page area, then count the columns.
  const layoutPages = () => {
    bookPages.style.width = '';
    const width = Math.floor(bookPages.getBoundingClientRect().width);
    if (!width) return;
    bookPages.style.width = width + 'px';
    bookPages.style.columnWidth = width + 'px';
    pageWidth = width;
    pageCount = Math.max(1, Math.round(bookPages.scrollWidth / width));
    pageNumberInput.max = pageCount;
    pageCountLabel.textContent = '/ ' + pageCount;
  };

  const pageStartX = () => bookPages.getBoundingClientRect().left - bookPages.scrollLeft;

  // Binary search: the first block that still has text on or after this page.
  const firstBlockOnPage = pageIndex => {
    const originX = pageStartX();
    let low = 0, high = blocks.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      const rects = blocks[middle].getClientRects();
      const endX = rects.length ? rects[rects.length - 1].right - originX : -Infinity;
      if (endX > pageIndex * pageWidth + 1) high = middle; else low = middle + 1;
    }
    return low;
  };

  const pageOfElement = element => {
    const firstRect = element.getClientRects()[0];
    if (!firstRect) return currentPage;
    const pageIndex = Math.floor((firstRect.left - pageStartX() + 1) / pageWidth);
    return Math.min(pageCount - 1, Math.max(0, pageIndex));
  };

  const showPage = (pageIndex, rememberPosition = true) => {
    currentPage = pageIndex;
    bookPages.scrollLeft = pageIndex * pageWidth;
    pageNumberInput.value = pageIndex + 1;
    if (rememberPosition) anchorBlockIndex = firstBlockOnPage(pageIndex);
    history.replaceState(null, '', '#L' + anchorBlockIndex);   // the shareable position
  };

  const goToPage = pageIndex => {
    if (pageIndex >= 0 && pageIndex < pageCount) showPage(pageIndex);
  };

  // After the layout changes, stay on the page that holds the reader's place.
  const relayout = () => {
    layoutPages();
    showPage(pageOfElement(blocks[anchorBlockIndex] || bookPages), false);
  };

  // A hash is either #L120 (block number) or the id/name of an element in the book.
  const hashTarget = hash => {
    const id = decodeURIComponent(hash.slice(1));
    const blockNumber = /^L(\d+)$/.exec(id);
    return blockNumber
      ? blocks[blockNumber[1]]
      : document.getElementById(id) || document.getElementsByName(id)[0];
  };

  const showHashTarget = () => {
    const target = hashTarget(location.hash);
    if (target) goToPage(pageOfElement(target));
  };

  // ---- Appearance ------------------------------------------------------
  const showingDarkTheme = () => prefs.colorScheme
    ? prefs.colorScheme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;

  const applyPrefs = () => {
    bookPages.style.fontSize = prefs.size + 'px';
    bookPages.style.fontFamily = FONT_FAMILIES[prefs.font];
    document.documentElement.style.colorScheme = prefs.colorScheme || 'light dark';
    themeButton.setAttribute('aria-pressed', String(showingDarkTheme()));
    savePrefs();
    relayout();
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
  pageNumberInput.addEventListener('change', () => {
    const wantedPage = (+pageNumberInput.value || 1) - 1;
    goToPage(Math.min(Math.max(wantedPage, 0), pageCount - 1));
  });

  contentsPanel.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    event.preventDefault();
    goToPage(pageOfElement(blocks[link.dataset.block]));
    contentsPanel.hidePopover();
  });
  contentsPanel.addEventListener('toggle', event => {
    const isOpen = event.newState === 'open';
    contentsToggle.textContent = isOpen ? '✕' : '☰';
    contentsToggle.setAttribute('aria-label', isOpen ? 'Close contents' : 'Open contents');
  });

  addEventListener('hashchange', showHashTarget);   // in-book links and shared links
  addEventListener('keydown', event => {
    if (event.target.tagName === 'INPUT') return;
    if (event.key === 'ArrowRight') goToPage(currentPage + 1);
    if (event.key === 'ArrowLeft')  goToPage(currentPage - 1);
  });

  // Re-flow when the screen changes size, and once images and fonts have loaded.
  new ResizeObserver(relayout).observe(reader);
  addEventListener('load', relayout);
  document.fonts?.ready.then(relayout);

  // ---- Start -----------------------------------------------------------
  applyPrefs();
  showHashTarget();
})();
