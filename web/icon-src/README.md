# App icon sources

- `icon.svg`: full-bleed version, used for maskable icons (Android crops it to its own shape).
- `icon-rounded.svg`: rounded square, used for regular icons and the favicon.

Regenerate the PNGs in `public/icons/` after changing the SVGs, e.g. with
[`@resvg/resvg-js`](https://www.npmjs.com/package/@resvg/resvg-js):
regular icons 72–512 px from `icon-rounded.svg`, `maskable-192/512` and `apple-touch-icon` (180 px)
from `icon.svg`, `favicon-48.png` from `icon-rounded.svg`.
