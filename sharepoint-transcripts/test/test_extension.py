# /// script
# dependencies = ["playwright"]
# ///
"""Load the real extension in Chromium against a mock Stream page.

Run: uv run test/test_extension.py   (needs `uvx playwright install chromium` once)
The mock's JSON fields and class names come from open-source exporters, not from a
live tenant, so a pass here does not prove Microsoft hasn't changed the real page.
"""
import json, os, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

EXT = Path(__file__).resolve().parent.parent / "extension"
N = 200
ENTRIES = [{"id": str(i), "startOffset": f"00:{i*20//60:02}:{i*20%60:02}.1234567", "endOffset": f"00:{(i*20+9)//60:02}:{(i*20+9)%60:02}.5",
            "speakerDisplayName": ["Ana Ruiz", "Bo <Lee>"][i // 3 % 2], "text": f"line {i} a < b"} for i in range(N)]

PAGE = """<title>Team: Weekly/Sync.mp4</title>
<div id=s style="height:300px;overflow-y:auto"><div id=l style="position:relative"></div></div>
<script>
const params = new URLSearchParams(location.search), mode = params.get('mode');
const draw = (es) => {
  l.style.height = es.length*40+'px';
  const render = () => { const f = Math.floor(s.scrollTop/40);
    l.innerHTML = es.slice(f, f+10).map((e,j)=>{ const i=f+j, first = i%3==0;
      return `<div class="ms-List-cell" data-list-index="${i}" style="position:absolute;top:${i*40}px;height:40px">`+
      (first?`<span class="itemDisplayName-1">${e.speakerDisplayName.replace('<','&lt;')}</span><span class="baseTimestamp-4">${Math.floor(i*20/60)}:${String(i*20%60).padStart(2,'0')}</span>`:'')+
      `<div class="entryText-4" aria-posinset="${i+1}" aria-setsize="${es.length}">${e.text.replace('<','&lt;')}</div></div>`}).join('') };
  s.onscroll = render; render(); };
const url = '/_api/v2.1/drives/d/items/i/media/transcripts/t/streamContent?format=json';
if (mode=='fetch') fetch(url).then(r=>r.json()).then(j=>{draw(j.entries); window.pageOk=true});
if (mode=='xhr') { const x=new XMLHttpRequest(); x.open('GET',url); x.responseType='json'; x.onload=()=>{draw(x.response.entries); window.pageOk=true}; x.send(); }
if (mode=='panel') { draw(ENTRIES); window.pageOk=true }
if (mode=='none') window.pageOk=true;
</script>""".replace("ENTRIES", json.dumps(ENTRIES))

def route(r):
    if "/_api/" in r.request.url: r.fulfill(json={"entries": ENTRIES})
    else: r.fulfill(body=PAGE, content_type="text/html")

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(), channel="chromium", headless=True,
        executable_path=os.environ.get("CHROMIUM"), accept_downloads=True,
        args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"])
    ctx.route("https://contoso.sharepoint.com/**", route)
    probe = ctx.new_page(); probe.goto("chrome://extensions")
    ext_id = probe.evaluate("async () => (await chrome.developerPrivate.getExtensionsInfo())[0].id")
    probe.close()

    def open_popup(mode, host="contoso.sharepoint.com"):
        page = ctx.new_page()
        page.goto(f"https://{host}/sites/x/_layouts/15/stream.aspx?id=/a.mp4&mode={mode}")
        page.wait_for_function("window.pageOk")
        page.wait_for_timeout(300)
        pop = ctx.new_page()
        # As a tab the popup would see itself as active; point it at the recording.
        pop.add_init_script("const q=chrome.tabs?.query.bind(chrome.tabs); if(q) chrome.tabs.query=async()=>(await q({})).filter(t=>t.url?.includes('sharepoint.com')).slice(-1)")
        errors = []; pop.on("pageerror", lambda e: errors.append(str(e)))
        pop.goto(f"chrome-extension://{ext_id}/popup.html")
        pop.wait_for_function("!document.querySelector('#status').textContent.startsWith('Looking')")
        assert not errors, errors
        return page, pop

    def download(pop, button):
        with pop.expect_download() as d: pop.click(button)
        return d.value.suggested_filename, Path(d.value.path()).read_text()

    texts = {}
    for mode in ("fetch", "xhr", "panel"):
        page, pop = open_popup(mode)
        if mode == "panel":
            assert "No transcript loaded" in pop.inner_text("#status")
            pop.click("#panel"); pop.wait_for_selector("#txt:visible", timeout=60000)
        status = pop.inner_text("#status"); print(mode, "|", status)
        assert status.startswith(f"{N} lines, 2 speakers"), status
        name, text = download(pop, "#txt"); texts[mode] = text
        assert name == "Team- Weekly-Sync.txt", name
        assert all(f"line {i} a < b" in text for i in range(N))
        assert text.count("[00:") + text.count("[01:") == 67
        name, vtt = download(pop, "#vtt")
        assert vtt.startswith("WEBVTT\n\n00:00:00.") and vtt.count("-->") == N
        assert "<v Bo &lt;Lee&gt;>line 3 a &lt; b</v>" in vtt
        if mode == "fetch":
            if os.environ.get("SHOT"): pop.screenshot(path=os.environ["SHOT"], clip=dict(x=0, y=0, width=320, height=240))
            pop.evaluate("navigator.clipboard.writeText = async (t) => { window.copied = t }")
            pop.click("#copy"); pop.wait_for_function("document.querySelector('#status').textContent === 'Copied.'")
            assert pop.evaluate("window.copied") == text
            # Moving to another recording in the same page must not offer the old transcript.
            page.evaluate("history.pushState({}, '', '?id=/b.mp4')")
            pop.reload(); pop.wait_for_selector("#panel:visible")
        page.close(); pop.close()
    assert texts["fetch"] == texts["xhr"] == texts["panel"]
    page, pop = open_popup("none")
    pop.click("#panel"); pop.wait_for_function("document.querySelector('#status').textContent.startsWith('No transcript panel')")
    print("ALL PASS")
    ctx.close()
