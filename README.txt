DISTORTED DOWNLOADER — COMPLETE WEBSITE PACKAGE
================================================

This package recreates the supplied Distort Downloader visual direction:
black interface, crimson-red and violet neon edges, the supplied Distort
logo, link input, preview card, video/audio tabs, resolution buttons,
format selector, download action, utility cards and bottom navigation.

FILES
-----
index.html                  Website page
style.css                   Responsive styling
script.js                   Frontend interactions and API calls
server.js                   Node.js API + yt-dlp download worker
package.json                Node dependencies and start command
Dockerfile                  Installs Node, yt-dlp, FFmpeg and dependencies
render.yaml                 Render Blueprint deployment configuration
assets/distort-logo.png     User-provided Distort logo
assets/interface-header.jpg Header crop from supplied interface reference
.gitignore                  Excludes generated files

IMPORTANT: A FRONTEND-ONLY HOST CANNOT DOWNLOAD VIDEO FROM ARBITRARY LINKS.
The site must be served by this Node.js backend (or another compatible
backend) because yt-dlp and FFmpeg run on the server. Opening index.html
locally will show the design, but Analyze/Download require the backend.

RUN LOCALLY (computer with Node.js, Python and FFmpeg)
------------------------------------------------------
1. Install Node.js 18 or newer.
2. Install yt-dlp and FFmpeg and make sure both are on PATH.
3. Open a terminal in this folder.
4. Run: npm install
5. Run: npm start
6. Open: http://localhost:3000

DEPLOY ONLINE WITH RENDER
------------------------
1. Extract this ZIP.
2. Upload the CONTENTS of the DISTORTED_DOWNLOADER folder to the root of a
   new GitHub repository. Ensure Dockerfile and render.yaml are at root.
3. Sign in to Render using GitHub.
4. Choose New -> Blueprint and select the repository.
5. Deploy the service. Render builds the Dockerfile, which installs yt-dlp
   and FFmpeg for the backend.
6. Open the HTTPS URL Render assigns to the service.

FEATURES
--------
- Link analysis through yt-dlp metadata extraction
- Thumbnail, title, uploader, views and duration preview when available
- Available video resolutions detected from the source
- Video or audio-only mode
- MP4 or WEBM merge selection for video
- Server-side download progress polling and file delivery
- Responsive layout for phone and desktop
- Queue/history/library/settings interface panels

SUPPORTED LINKS AND LIMITATIONS
-------------------------------
yt-dlp supports many public video sites, but no implementation can promise
that every URL will work. Site changes, unsupported providers, private or
login-only posts, region restrictions, age restrictions, DRM, rate limits,
and unavailable formats can prevent extraction. The backend does not bypass
DRM or access controls. Use content you own or have permission to download.

OPERATIONS / HOSTING NOTES
--------------------------
- The Render free tier may sleep while idle and may not have enough CPU,
  memory, execution time or disk for large/4K downloads.
- Downloads are stored temporarily in ./downloads and cleaned after about
  six hours. Ephemeral hosting storage can be lost on redeploy/restart.
- This is a starter deployment, not a hardened public multi-user service.
  Add authentication, per-user quotas, rate limiting, durable storage and
  abuse monitoring before opening it to the public.
- The server validates HTTPS and rejects private/local destination IPs.
  Keep the runtime and yt-dlp updated.
