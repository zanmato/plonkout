/**
 * Keeps the page behind a modal still. The document is the page's scroller,
 * and iOS Safari still scrolls it by touch under overflow hidden, so the body
 * is pinned in place with position fixed, at the spot it was scrolled to.
 * Modals can stack, so the page only scrolls again when the last one lets go,
 * and then returns to where it was.
 */
let holders = 0;
let savedY = 0;

function pin() {
  savedY = window.scrollY;
  const body = document.body.style;
  body.position = "fixed";
  body.top = `-${savedY}px`;
  body.left = "0";
  body.right = "0";
  body.width = "100%";
  document.documentElement.style.overflow = "hidden";
}

function unpin() {
  const body = document.body.style;
  body.position = "";
  body.top = "";
  body.left = "";
  body.right = "";
  body.width = "";
  document.documentElement.style.overflow = "";
  window.scrollTo(0, savedY);
}

/** Locks the page and returns the function that releases this hold. */
export function lockScroll(): () => void {
  if (holders++ === 0) pin();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--holders === 0) unpin();
  };
}
