/**
 * keyboardAwareInputs.js
 * Keeps the field being typed in visible above the phone keyboard, on every screen.
 *
 * Most screens are a full-height box (h-screen) with their own scroll area. When the
 * Android keyboard opens, that box keeps its height, and nothing scrolled the focused
 * field up, so on long forms (e.g. onboarding "City / Village") the field and what was
 * typed sat hidden behind the keyboard.
 *
 * On focus of a text field this waits for the keyboard, measures the part of the
 * screen that is still visible (visualViewport, which shrinks with the keyboard in the
 * browser and in the app's WebView) and scrolls the field's own scroll area so the
 * field sits in the upper part of it. If the field is near the end of the form, the
 * scroll area gets temporary bottom space (the keyboard's height) so it can scroll far
 * enough; that space goes when the keyboard closes.
 *
 * Opt out for a field or area with data-keyboard-ignore (e.g. a chat composer that is
 * already pinned above the keyboard).
 */

const TEXT_INPUT_TYPES = new Set(['', 'text', 'search', 'email', 'tel', 'url', 'number', 'password', 'date', 'datetime-local', 'month', 'time', 'week']);

const isTextField = (el) => {
  if (!el || el.closest?.('[data-keyboard-ignore]')) return false;
  if (el.tagName === 'TEXTAREA') return !el.readOnly && !el.disabled;
  if (el.tagName === 'INPUT') return TEXT_INPUT_TYPES.has((el.getAttribute('type') || '').toLowerCase()) && !el.readOnly && !el.disabled;
  return !!el.isContentEditable;
};

/** The nearest ancestor that scrolls vertically (null = only the page itself). */
const scrollAreaOf = (el) => {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const { overflowY } = window.getComputedStyle(p);
    if ((overflowY === 'auto' || overflowY === 'scroll') && p.clientHeight > 0) return p;
  }
  return null;
};

/** The part of the screen not covered by the keyboard, in client coordinates. */
const visibleArea = () => {
  const vv = window.visualViewport;
  const top = vv ? vv.offsetTop : 0;
  const height = vv ? vv.height : window.innerHeight;
  return { top, bottom: top + height, keyboard: vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0 };
};

export const installKeyboardAwareInputs = () => {
  if (typeof window === 'undefined' || window.__keyboardAwareInputs) return;
  window.__keyboardAwareInputs = true;

  let padded = null;        // { el, original } — the scroll area we gave extra bottom space
  let revealTimer = null;

  const removePadding = () => {
    if (!padded) return;
    padded.el.style.paddingBottom = padded.original;
    padded = null;
  };

  const reveal = () => {
    const el = document.activeElement;
    if (!isTextField(el) || !el.isConnected) return;

    const area = visibleArea();
    // Keep clear of the sticky header at the top and leave a small gap above the keyboard
    const safeTop = area.top + 80;
    const safeBottom = area.bottom - 24;
    const r = el.getBoundingClientRect();
    if (r.top >= safeTop && r.bottom <= safeBottom) return; // already visible

    const scroller = scrollAreaOf(el);
    // Aim: the field about a third of the way down the visible part
    const targetTop = safeTop + Math.max(0, (safeBottom - safeTop - r.height) * 0.3);
    const delta = r.top - targetTop;

    if (scroller) {
      // Not enough content below the field to scroll it up: add the keyboard's height
      if (delta > 0 && scroller.scrollTop + delta > scroller.scrollHeight - scroller.clientHeight) {
        if (!padded || padded.el !== scroller) {
          removePadding();
          padded = { el: scroller, original: scroller.style.paddingBottom };
          const base = parseFloat(window.getComputedStyle(scroller).paddingBottom) || 0;
          scroller.style.paddingBottom = `${base + Math.max(area.keyboard, window.innerHeight * 0.45)}px`;
        }
      }
      scroller.scrollBy({ top: delta, behavior: 'smooth' });
    } else if (document.scrollingElement && document.scrollingElement.scrollHeight > window.innerHeight) {
      window.scrollBy({ top: delta, behavior: 'smooth' });
    }
  };

  // The keyboard takes a moment to open; check again once it has (and after the
  // suggestion bar changes the visible height)
  const scheduleReveal = () => {
    clearTimeout(revealTimer);
    revealTimer = setTimeout(reveal, 320);
  };

  document.addEventListener('focusin', (e) => {
    if (isTextField(e.target)) scheduleReveal();
  });

  document.addEventListener('focusout', () => {
    // Moving to the next field keeps the space; leaving all fields removes it
    setTimeout(() => { if (!isTextField(document.activeElement)) removePadding(); }, 150);
  });

  // Typing into a field that is already focused when the keyboard reopens (tap again)
  document.addEventListener('click', (e) => {
    if (isTextField(e.target) && e.target === document.activeElement) scheduleReveal();
  }, true);

  const vv = window.visualViewport;
  const onViewportChange = () => {
    if (isTextField(document.activeElement)) scheduleReveal();
    // Keyboard closed while a field stays focused (Android back button)
    if (visibleArea().keyboard < 80 && window.visualViewport?.height >= window.innerHeight * 0.9) removePadding();
  };
  if (vv) vv.addEventListener('resize', onViewportChange);
  else window.addEventListener('resize', onViewportChange);
};

export default installKeyboardAwareInputs;
