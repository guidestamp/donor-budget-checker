import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'https://donor-budget-checker.pages.dev/';
const EXPECTED_TITLE = 'Donor Budget Checker: find errors before your donor does';
const EXPECTED_DESCRIPTION =
  'A free check for NGO grant budgets, in English and Arabic. Your file stays in your browser.';
const EXPECTED_IMAGE_URL = `${BASE_URL}preview.png`;

function parseHeadMetaTags(html) {
  const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  assert.ok(headMatch, 'Expected <head> section in docs/index.html');
  const head = headMatch[1];

  const byProperty = new Map();
  const byName = new Map();

  const metaRegex = /<meta\b([\s\S]*?)\/?>/gi;
  let match;
  while ((match = metaRegex.exec(head)) !== null) {
    const attrsText = match[1];
    const attrs = {};
    const attrRegex = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    let attrMatch;
    while ((attrMatch = attrRegex.exec(attrsText)) !== null) {
      const key = attrMatch[1].toLowerCase();
      const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
      attrs[key] = val;
    }

    if (attrs.property && 'content' in attrs) {
      byProperty.set(attrs.property.toLowerCase(), attrs.content);
    }
    if (attrs.name && 'content' in attrs) {
      byName.set(attrs.name.toLowerCase(), attrs.content);
    }
  }

  return { byProperty, byName };
}

describe('Link preview metadata and image', () => {
  it('defines all required Open Graph and X meta tags with full addresses', () => {
    const htmlPath = path.join(__dirname, '../docs/index.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    const { byProperty, byName } = parseHeadMetaTags(html);

    assert.equal(byProperty.get('og:type'), 'website');
    assert.equal(byProperty.get('og:title'), EXPECTED_TITLE);
    assert.equal(byProperty.get('og:description'), EXPECTED_DESCRIPTION);
    assert.equal(byProperty.get('og:url'), BASE_URL);
    assert.ok(byProperty.get('og:url').startsWith(BASE_URL));
    assert.equal(byProperty.get('og:image'), EXPECTED_IMAGE_URL);
    assert.ok(byProperty.get('og:image').startsWith(BASE_URL));
    assert.equal(byProperty.get('og:image:width'), '1200');
    assert.equal(byProperty.get('og:image:height'), '630');
    assert.ok(
      typeof byProperty.get('og:image:alt') === 'string' &&
        byProperty.get('og:image:alt').trim().length > 0,
      'Expected non-empty og:image:alt'
    );

    assert.equal(byName.get('twitter:card'), 'summary_large_image');
    assert.equal(byName.get('twitter:title'), EXPECTED_TITLE);
    assert.equal(byName.get('twitter:description'), EXPECTED_DESCRIPTION);
    assert.equal(byName.get('twitter:image'), EXPECTED_IMAGE_URL);
    assert.ok(byName.get('twitter:image').startsWith(BASE_URL));
  });

  it('ships docs/preview.png at 1200 x 630 pixels and under 300 KB matching meta URLs', () => {
    const htmlPath = path.join(__dirname, '../docs/index.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    const { byProperty, byName } = parseHeadMetaTags(html);

    const imagePath = path.join(__dirname, '../docs/preview.png');
    assert.ok(fs.existsSync(imagePath), 'Expected docs/preview.png to exist');

    const stats = fs.statSync(imagePath);
    assert.ok(stats.isFile(), 'Expected docs/preview.png to be a regular file');
    assert.ok(stats.size > 0, 'Expected docs/preview.png to be non-empty');
    assert.ok(stats.size < 300 * 1024, `Expected docs/preview.png under 300 KB, got ${stats.size} bytes`);
    assert.ok(stats.size < 300000, `Expected docs/preview.png under 300,000 bytes, got ${stats.size} bytes`);

    const buf = fs.readFileSync(imagePath);
    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.ok(buf.length >= 24, 'Expected PNG buffer to contain header and IHDR chunk');
    assert.deepEqual(buf.subarray(0, 8), pngSignature, 'Expected valid PNG signature');
    assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR', 'Expected IHDR chunk');

    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.equal(width, 1200, `Expected preview width 1200, got ${width}`);
    assert.equal(height, 630, `Expected preview height 630, got ${height}`);

    assert.equal(byProperty.get('og:image'), EXPECTED_IMAGE_URL);
    assert.equal(byName.get('twitter:image'), EXPECTED_IMAGE_URL);
  });
});
