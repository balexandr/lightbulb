// Production server for the Expo Router web build (app.json -> web.output: "server").
// `expo export -p web` produces two folders under dist/:
//   dist/client — static HTML/JS/CSS/assets
//   dist/server — the API routes and SSR handlers (e.g. /api/illuminate)
// This just serves the former as static files and hands everything else to
// the latter via expo-server's Express adapter. Run `npm run build` first.
const path = require('path');
const express = require('express');
const { createRequestHandler } = require('expo-server/adapter/express');

const CLIENT_BUILD_DIR = path.join(__dirname, 'dist/client');
const SERVER_BUILD_DIR = path.join(__dirname, 'dist/server');

const app = express();
app.disable('x-powered-by');

// Standard browser protections for every response.
app.use((req, res, next) => {
  res.set({
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});

// The app's requests are a few stories at most; anything this big is not one.
const MAX_API_BODY_BYTES = 256 * 1024;
app.use('/api', (req, res, next) =>
  Number(req.headers['content-length']) > MAX_API_BODY_BYTES ? res.status(413).json({ error: 'Request too large.' }) : next()
);

// Lightbulb is a phone app: this server is here for its API and legal
// pages. The web version exists for development, so any other page goes to
// the landing page. Set SHOW_WEB_APP=true to see it anyway.
const LANDING_PAGE = 'https://getlightbulb.app/';
const PUBLIC_PATH = /^\/(?:api|_expo|assets)\/|^\/(?:privacy|terms)(?:\.html)?\/?$|\.(?!html$)[a-z0-9]+$/i;
if (process.env.SHOW_WEB_APP !== 'true') {
  app.use((req, res, next) => (PUBLIC_PATH.test(req.path) ? next() : res.redirect(302, LANDING_PAGE)));
}

app.use(express.static(CLIENT_BUILD_DIR));
app.use(createRequestHandler({ build: SERVER_BUILD_DIR }));

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
