#!/usr/bin/env node
// Switches the app to one client: node scripts/use-brand.js <id>   (npm run brand -- <id>)
// Copies brand/<id>/images/* into assets/images/ and writes src/brand.generated.json, which the app and app.config.js read.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const id = process.argv[2] || 'default';
const dir = path.join(root, 'brand', id);
if (!fs.existsSync(path.join(dir, 'brand.json'))) {
  console.error(`No brand "${id}". Brands: ${fs.readdirSync(path.join(root, 'brand')).join(', ')}`);
  process.exit(1);
}
const brand = JSON.parse(fs.readFileSync(path.join(dir, 'brand.json'), 'utf8'));
const required = ['appName', 'slug', 'scheme', 'androidPackage', 'iosBundleId', 'apiUrl', 'webUrl'];
const missing = required.filter((k) => !brand[k]);
if (missing.length) { console.error(`brand/${id}/brand.json is missing: ${missing.join(', ')}`); process.exit(1); }
if (/YOUR-CLIENT-SITE/.test(brand.apiUrl) && id !== 'default') { console.error(`brand/${id}/brand.json still has the placeholder apiUrl.`); process.exit(1); }
const imgDir = path.join(dir, 'images');
const out = path.join(root, 'assets', 'images');
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(imgDir)) fs.copyFileSync(path.join(imgDir, f), path.join(out, f));
fs.writeFileSync(path.join(root, 'src', 'brand.generated.json'), JSON.stringify(brand, null, 2) + '\n');
console.log(`Brand set to "${brand.appName}" (${id}). Now run: npx expo start   or   npx expo prebuild && build.`);
