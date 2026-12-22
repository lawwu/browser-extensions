// Pure helpers: transcript entries in, text out.

/** "01:02:03.45", "2:03" or a number of seconds -> seconds (null if unreadable). */
export function toSeconds(value) {
  if (typeof value === "number") return value;
  if (!/^\d+(:\d+){0,2}(\.\d+)?$/.test(String(value ?? "").trim())) return null;
  return String(value).trim().split(":").reduce((sum, part) => sum * 60 + parseFloat(part), 0);
}

const pad = (n, width = 2) => String(n).padStart(width, "0");

export function clock(seconds) {
  const s = Math.floor(seconds);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

function vttTime(seconds) {
  const ms = Math.round(seconds * 1000);
  return `${clock(Math.floor(ms / 1000))}.${pad(ms % 1000, 3)}`;
}

/** Parse times, drop empty lines, and fill a missing time from its neighbours. */
export function normalize(raw) {
  const entries = raw
    .map((e) => ({ ...e, start: toSeconds(e.start), end: toSeconds(e.end), text: e.text.trim() }))
    .filter((e) => e.text);
  let last = 0;
  for (const e of entries) last = e.start = e.start ?? last;
  entries.forEach((e, i) => {
    if (e.end === null || e.end <= e.start) e.end = Math.max(entries[i + 1]?.start ?? 0, e.start + 1);
  });
  return entries;
}

/** Readable text: one paragraph per speaker turn. */
export function toText(entries, title) {
  const turns = [];
  for (const e of entries) {
    const turn = turns.at(-1);
    if (turn && turn.speaker === e.speaker) turn.lines.push(e.text);
    else turns.push({ speaker: e.speaker, start: e.start, lines: [e.text] });
  }
  const body = turns.map((t) => `[${clock(t.start)}] ${t.speaker || "Unknown speaker"}\n${t.lines.join(" ")}`);
  return [title, ...body].join("\n\n") + "\n";
}

export function toVtt(entries) {
  const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const cues = entries.map((e) => {
    const text = escape(e.text.replace(/\s*\n\s*/g, " "));
    const voice = e.speaker ? `<v ${escape(e.speaker)}>${text}</v>` : text;
    return `${vttTime(e.start)} --> ${vttTime(e.end)}\n${voice}`;
  });
  return ["WEBVTT", ...cues].join("\n\n") + "\n";
}

export function safeName(title) {
  return title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 120) || "transcript";
}
