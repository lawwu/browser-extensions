# SharePoint transcript saver

A browser extension that saves the transcript of a SharePoint / Stream recording as
text or captions. One folder, [`extension/`](extension/), works in both Chrome and Edge.

**The problem:** someone who can only view a recording can read its transcript beside
the video, but Stream gives the Download button to owners and editors.

To install, see the [main README](../README.md#install).

## Use

Open the recording, open **Transcript** beside the video, and click the extension icon.
Copy the text, or save it as `.txt` (grouped by speaker) or `.vtt` (captions).
If it finds nothing after a reload, **Read it from the Transcript panel** scrolls the
panel and collects the lines. It warns when it could not get them all.

## How it works

- `hook.js` keeps a copy of the transcript JSON when Stream itself downloads it.
- `page.js` holds the panel-scrolling fallback; `format.js` writes the output.
- It makes no requests, reads no tokens and sends nothing anywhere. It cannot get a
  transcript the signed-in person is not allowed to view.
- It covers `*.sharepoint.com`, not the Teams app or teams.microsoft.com.

Never commit a saved transcript to this repo.

## Package and test

```bash
(cd extension && zip -qr ../sharepoint-transcript-saver.zip .)
```

```bash
uv run test/test_extension.py
```

The test loads the extension in Chromium against a mock page. It needs
`uvx playwright install chromium` once, or `CHROMIUM` set to a browser binary.

## Status

Not yet tried on a real recording or in Edge. The mock's field and class names come from
two open-source exporters, `brendangooden/ms-teams-sharepoint-downloader` and
`SauliusDev/sharepoint-transcript-exporter`.
