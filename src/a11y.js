/* ═════════════ ҚОЛЖЕТІМДІЛІК ═════════════
   Ашық диалогтың ішінде Tab айналып жүреді (focus trap). */
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

const visible = el => !el.hidden && el.offsetParent !== null && getComputedStyle(el).visibility !== "hidden";

/** Ең үстіңгі ашық диалог: модальдар кабинеттің үстінде тұрады. */
function topDialog(){
  const open = [...document.querySelectorAll(".modal:not([hidden])")];
  if (open.length) return open[open.length - 1];
  const cab = document.getElementById("cab");
  return cab && !cab.hidden ? cab : null;
}

export function initFocusTrap(){
  addEventListener("keydown", e => {
    if (e.key !== "Tab") return;
    const box = topDialog(); if (!box) return;
    const items = [...box.querySelectorAll(FOCUSABLE)].filter(visible);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    const inside = box.contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === first || !inside)){ e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !inside)){ e.preventDefault(); first.focus(); }
  });
}
