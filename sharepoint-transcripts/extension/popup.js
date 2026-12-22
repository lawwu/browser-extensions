import { clock, normalize, safeName, toText, toVtt } from "./format.js";
import { readCapture, readPanel } from "./page.js";

const $ = (id) => document.getElementById(id);
const say = (message) => { $("status").textContent = message; };

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const title = (tab.title || "").replace(/\.(mp4|m4a|mov|webm)\b.*$/i, "").trim() || "Transcript";
let entries = [];

async function runInPage(func) {
  const frames = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, world: "MAIN", func });
  return frames.map((f) => f.result).find(Boolean) ?? null;
}

function show(raw, total = 0) {
  entries = normalize(raw);
  const people = new Set(entries.map((e) => e.speaker).filter(Boolean)).size;
  const summary = `${entries.length} lines, ${people} speaker${people === 1 ? "" : "s"}, ends at ${clock(entries.at(-1)?.end ?? 0)}.`;
  say(raw.length < total ? `Incomplete: only ${raw.length} of ${total} lines were read. ${summary}` : summary);
  $("title").textContent = title;
  $("save").hidden = !entries.length;
  $("panel").hidden = true;
}

function save(content, extension, type) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = `${safeName(title)}.${extension}`;
  link.click();
  say(`Saved ${link.download}`);
}

$("txt").onclick = () => save(toText(entries, title), "txt", "text/plain");
$("vtt").onclick = () => save(toVtt(entries), "vtt", "text/vtt");
$("copy").onclick = async () => {
  await navigator.clipboard.writeText(toText(entries, title));
  say("Copied.");
};
$("panel").onclick = async () => {
  $("panel").disabled = true;
  say("Reading the panel. Keep this window open…");
  try {
    const result = await runInPage(readPanel);
    if (result) show(result.entries, result.total);
    else say("No transcript panel found. Open Transcript beside the video, then try again.");
  } catch (error) {
    say(`Could not read the panel: ${error.message}`);
  }
  $("panel").disabled = false;
};

try {
  const captured = await runInPage(readCapture);
  if (captured) show(captured);
  else {
    say("No transcript loaded yet. Reload the page, open Transcript beside the video, then click this icon again.");
    $("panel").hidden = false;
  }
} catch {
  say("Open a recording on SharePoint first, then click this icon.");
}
