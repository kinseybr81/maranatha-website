MBF V2 HOMEPAGE PUBLIC FEED — STAGING-ONLY STEP
===============================================
Original site source reviewed: MBF Website.zip, October 22, 2026.
This package DOES NOT replace your website or any Cloudflare Worker.

FILES
  js/cms-public-feed.mjs         Add this new file to your existing website js folder.
  tests/cms-public-feed.test.mjs Optional Node.js offline regression tests.

EXACT WEBSITE EDIT
  File: index.html (existing website root)
  Location: immediately BEFORE the existing <script src="js/main.js"></script> near the end.
  Add exactly:
    <script type="module" src="js/cms-public-feed.mjs"></script>

EXACT LOCAL TEST
  From the extracted package folder, run:
    node --test .\tests\cms-public-feed.test.mjs

Then open your local website from its root using:
    py -m http.server 8000
  Browser: http://localhost:8000/

The V2 /api/content feed has a 45-minute freshness limit. With the 15-minute
trigger intentionally disabled, it may return HTTP 503; the announcements
section will then remain hidden by design. Do not enable any trigger or deploy
anything to Cloudflare to test this module. A subsequent controlled V2 manual
publish/refresh can be used to renew freshness if approved.

NOTES
  - Read-only GET to existing TEST Cloudflare V2 Worker endpoint.
  - CMS title, description, and location use DOM textContent, not innerHTML.
  - Does not display image URLs until approved image hosting exists.
  - Does not alter the unrelated existing homepage featured slider.
  - Existing section is hidden unless the validated public feed has items.
  - Does not deploy to the real mbftopeka.org / ShareFaith website.
  - No credentials or private CMS data are included in this ZIP.
