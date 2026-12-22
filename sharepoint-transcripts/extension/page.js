// Functions the popup injects into the page. Each must be self-contained.

/** The newest transcript the hook captured for the recording now on screen. */
export function readCapture() {
  const saver = window.__transcriptSaver;
  return saver?.captures.findLast((c) => c.key === saver.pageKey())?.entries ?? null;
}

/** Fallback: scroll the Transcript panel and collect rows as they are drawn. */
export async function readPanel() {
  const cells = () => [...document.querySelectorAll(".ms-List-cell")].filter((c) => c.querySelector("[class*='entryText-']"));
  if (!cells().length) return null;

  let scroller = cells()[0].parentElement;
  while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) {
    scroller = scroller.parentElement;
  }
  const rows = new Map();
  let total = 0;
  const textOf = (cell, name) => cell.querySelector(`[class*='${name}-']`)?.textContent.trim() || "";
  const collect = () => {
    for (const cell of cells()) {
      const positioned = cell.matches("[aria-posinset]") ? cell : cell.querySelector("[aria-posinset]");
      const index = Number(positioned?.getAttribute("aria-posinset") ?? cell.dataset.listIndex);
      if (Number.isNaN(index)) continue;
      total = Math.max(total, Number(positioned?.getAttribute("aria-setsize")) || 0);
      rows.set(index, {
        start: textOf(cell, "baseTimestamp"),
        speaker: textOf(cell, "itemDisplayName"),
        text: textOf(cell, "entryText"),
      });
    }
  };
  const settle = () => new Promise((r) => setTimeout(r, 200));

  if (scroller) {
    const original = scroller.scrollTop;
    scroller.scrollTop = 0;
    await settle();
    for (;;) {
      collect();
      const before = scroller.scrollTop;
      scroller.scrollTop = before + scroller.clientHeight * 0.7;
      await settle();
      if (scroller.scrollTop <= before) break;
    }
    collect();
    scroller.scrollTop = original;
  } else collect();

  // Only the first row of a speaker's turn shows the name.
  let speaker = "";
  const entries = [...rows].sort(([a], [b]) => a - b).map(([, row]) => {
    speaker = row.speaker || speaker;
    return { ...row, speaker };
  });
  return entries.length ? { entries, total } : null;
}
