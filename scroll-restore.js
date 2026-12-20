history.scrollRestoration = 'manual';
const q = k => document.getElementById(k) || document.querySelector(`a[name="${CSS.escape(k)}"]`);
let t;
addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => {
  const a = [...document.querySelectorAll('[id],a[name]')].filter(e => e.getClientRects().length && e.getBoundingClientRect().top <= 0).pop();
  const o = a ? Math.round(-a.getBoundingClientRect().top) : 1e9;
  history.replaceState(null, '', '#' + (o < innerHeight * 1.5 ? encodeURIComponent(a.id || a.name) + '@' + o : 'y=' + Math.round(scrollY)));
}, 150); });
addEventListener('load', () => {
  const [k, o = 0] = decodeURIComponent(location.hash.slice(1)).split('@'), el = q(k);
  if (/^y=\d+$/.test(k)) scrollTo(0, +k.slice(2)); else if (el) scrollTo(0, el.getBoundingClientRect().top + scrollY + +o);
});
