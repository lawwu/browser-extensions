// Runs in the page before Stream's own code. Stream downloads the transcript as
// JSON to draw its Transcript panel; this keeps a copy of that response.
// It makes no requests of its own and never reads tokens, headers or cookies.
(() => {
  if (window.__transcriptSaver) return;
  const captures = [];
  // Stream can switch recordings without a page load, so tag each capture.
  const pageKey = () => new URLSearchParams(location.search).get("id") || location.pathname;
  window.__transcriptSaver = { captures, pageKey };

  const worthReading = (url, type) => /transcript/i.test(url) || /json/i.test(type || "");

  function inspect(text, key) {
    if (!text || !text.includes('"entries"') || !text.includes('"startOffset"')) return;
    const entries = JSON.parse(text).entries;
    if (!Array.isArray(entries) || !entries.length) return;
    captures.push({
      key,
      entries: entries.map((e) => ({
        start: e.startOffset,
        end: e.endOffset,
        speaker: e.speakerDisplayName || "",
        text: e.text || "",
      })),
    });
  }

  const realFetch = window.fetch;
  window.fetch = function (...args) {
    const key = pageKey();
    const promise = realFetch.apply(this, args);
    promise
      .then(async (res) => {
        const url = res.url || String(args[0]?.url || args[0]);
        if (res.ok && worthReading(url, res.headers.get("content-type"))) {
          inspect(await res.clone().text(), key);
        }
      })
      .catch(() => {}); // never disturb the page
    return promise;
  };

  const realSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    const key = pageKey();
    this.addEventListener("load", () => {
      try {
        if (!worthReading(this.responseURL, this.getResponseHeader("content-type"))) return;
        if (this.responseType === "" || this.responseType === "text") inspect(this.responseText, key);
        else if (this.responseType === "json") inspect(JSON.stringify(this.response), key);
      } catch {}
    });
    return realSend.apply(this, args);
  };
})();
