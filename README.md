# Webooker

WEb-eBOOK-enablER Demo for Project Gutenberg HTML books.

## View the demo

1. Open **<a href="./5200.htm">`5200.htm`</a>** to view the book. 

2. Install and cache the book in Safari, use **Add to Home Screen** (in Safari’s “Share icon” menu); or in a supported Android browser, choose **Install app**.

3. Then use the link at the top of the page to enable a paginated ebook-like view. The link is shown as

> “Enhanced Web View: __View with on-page controls__. Supports mobile, dark theme, text resizing, and pagination.”

4. Enjoy your reading experience with a Book-as-app icon on your phone or tablet.

## Implementation steps

The first alteration to the standard PG books needed are shown in this <a href="https://github.com/Rossolson/webooker/commit/a47652b4d4163b83092f676a95ac925939c35a86">diff to enable the PWA downloadable book “app”</a>. The changes add about 20 lines of code.

The second change, shown in this <a href="https://github.com/Rossolson/webooker/commit/bbb3c1e83ce7977942106890122156b1b952668c">diff adds the pagination UI</a> as well as: the mobile viewport; device-directet light and dark modes; a Table of Contents UI; text resizing widgets. This “script in a link” was originally developed as a bookmarklet to use on any PG book HTML rendering. (It’s an alpha-quality proof of concept and should be refactored or replaced.)
