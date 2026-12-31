#!/usr/bin/env node
// Creates a new client brand:
//   npm run new-client -- --id sunrise --name "Sunrise Classes" --api https://sunrise.example/api/v1 --web https://sunrise.example \
//                         [--primary "#0ea5e9"] [--phone "+91 98xxxxxxx"] [--email a@b.com] [--package com.sunrise.app]
// then drop the client's logo/icons into brand/<id>/images/ (same file names as brand/default/images) and run: npm run brand -- <id>
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const id = (arg('id') || '').toLowerCase();
if (!/^[a-z][a-z0-9-]{1,30}$/.test(id) || !arg('name') || !arg('api') || !arg('web')) {
  console.error('Usage: npm run new-client -- --id <short-id> --name "<App name>" --api <https://site/api/v1> --web <https://site> [--primary "#hex"] [--phone ..] [--email ..] [--package com.x.y]');
  process.exit(1);
}
const dest = path.join(root, 'brand', id);
if (fs.existsSync(dest)) { console.error(`brand/${id} already exists.`); process.exit(1); }
const base = JSON.parse(fs.readFileSync(path.join(root, 'brand', 'default', 'brand.json'), 'utf8'));
const pkg = arg('package', `com.${id.replace(/-/g, '')}.app`);
const brand = {
  ...base, id, appName: arg('name'), tagline: arg('tagline', base.tagline), slug: id, scheme: id.replace(/-/g, ''),
  androidPackage: pkg, iosBundleId: pkg, apiUrl: arg('api').replace(/\/$/, ''), webUrl: arg('web').replace(/\/$/, ''),
  support: { phone: arg('phone', ''), email: arg('email', '') },
};
const primary = arg('primary');
if (primary) {
  brand.colors = { light: { ...base.colors.light, p: primary, pt: primary, pm: primary }, dark: { ...base.colors.dark, p: primary, pt: primary, pm: primary } };
}
fs.mkdirSync(path.join(dest, 'images'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'brand', 'default', 'images'))) fs.copyFileSync(path.join(root, 'brand', 'default', 'images', f), path.join(dest, 'images', f));
fs.writeFileSync(path.join(dest, 'brand.json'), JSON.stringify(brand, null, 2) + '\n');
console.log(`Created brand/${id}. Next:\n 1. Replace the placeholder images in brand/${id}/images/ with the client's logo and icons.\n 2. npm run brand -- ${id}\n 3. npx expo start   (or build the APK, see README)`);
