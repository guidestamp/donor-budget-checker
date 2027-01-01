import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'https://donor-budget-checker.pages.dev/';
const CALC_URL = `${BASE_URL}indirect-costs/`;
const EXPECTED_TITLE = 'Donor Budget Checker: find errors before your donor does';
const EXPECTED_DESCRIPTION =
  'A free check for NGO grant budgets, in English and Arabic. Your file stays in your browser.';
const EXPECTED_IMAGE_URL = `${BASE_URL}preview.png`;
const EXPECTED_CALC_SOCIAL_TITLE = 'Free indirect cost calculator for NGO grants';
const EXPECTED_CALC_IMAGE_URL = `${CALC_URL}preview.png`;
const EXPECTED_SITEMAP_URL = `${BASE_URL}sitemap.xml`;

function parseTagAttributes(attrsText) {
  const attrs = {};
  const attrRegex = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let attrMatch;
  while ((attrMatch = attrRegex.exec(attrsText)) !== null) {
    const key = attrMatch[1].toLowerCase();
    attrs[key] = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
  }
  return attrs;
}

function parseHeadMetaTags(html, label = 'HTML document') {
  const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  assert.ok(headMatch, `Expected <head> section in ${label}`);
  const head = headMatch[1];

  const byProperty = new Map();
  const byName = new Map();

  const metaRegex = /<meta\b([\s\S]*?)\/?>/gi;
  let match;
  while ((match = metaRegex.exec(head)) !== null) {
    const attrs = parseTagAttributes(match[1]);

    if (attrs.property && 'content' in attrs) {
      byProperty.set(attrs.property.toLowerCase(), attrs.content);
    }
    if (attrs.name && 'content' in attrs) {
      byName.set(attrs.name.toLowerCase(), attrs.content);
    }
  }

  const canonicalLinks = [];
  const linkRegex = /<link\b([\s\S]*?)\/?>/gi;
  while ((match = linkRegex.exec(head)) !== null) {
    const attrs = parseTagAttributes(match[1]);
    if (
      typeof attrs.rel === 'string' &&
      attrs.rel.toLowerCase().split(/\s+/).includes('canonical') &&
      'href' in attrs
    ) {
      canonicalLinks.push(attrs.href);
    }
  }

  return { byProperty, byName, canonicalLinks };
}

function assertPreviewPng(imagePath, label) {
  assert.ok(fs.existsSync(imagePath), `Expected ${label} to exist`);

  const stats = fs.statSync(imagePath);
  assert.ok(stats.isFile(), `Expected ${label} to be a regular file`);
  assert.ok(stats.size > 0, `Expected ${label} to be non-empty`);
  assert.ok(stats.size < 300 * 1024, `Expected ${label} under 300 KB, got ${stats.size} bytes`);
  assert.ok(stats.size < 300000, `Expected ${label} under 300,000 bytes, got ${stats.size} bytes`);

  const buf = fs.readFileSync(imagePath);
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(buf.length >= 24, `Expected PNG buffer for ${label} to contain header and IHDR chunk`);
  assert.deepEqual(buf.subarray(0, 8), pngSignature, `Expected valid PNG signature for ${label}`);
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR', `Expected IHDR chunk for ${label}`);

  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  assert.equal(width, 1200, `Expected ${label} width 1200, got ${width}`);
  assert.equal(height, 630, `Expected ${label} height 630, got ${height}`);
}

describe('Link preview metadata and image', () => {
  it('defines all required Open Graph and X meta tags with full addresses', () => {
    const htmlPath = path.join(__dirname, '../docs/index.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    const { byProperty, byName } = parseHeadMetaTags(html, 'docs/index.html');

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
    const { byProperty, byName } = parseHeadMetaTags(html, 'docs/index.html');

    assertPreviewPng(path.join(__dirname, '../docs/preview.png'), 'docs/preview.png');

    assert.equal(byProperty.get('og:image'), EXPECTED_IMAGE_URL);
    assert.equal(byName.get('twitter:image'), EXPECTED_IMAGE_URL);
  });

  it('ships docs/indirect-costs/preview.png and updated calculator preview tags', () => {
    const htmlPath = path.join(__dirname, '../docs/indirect-costs/index.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    const { byProperty, byName } = parseHeadMetaTags(html, 'docs/indirect-costs/index.html');

    assertPreviewPng(
      path.join(__dirname, '../docs/indirect-costs/preview.png'),
      'docs/indirect-costs/preview.png'
    );

    assert.equal(byProperty.get('og:type'), 'website');
    assert.equal(byProperty.get('og:title'), EXPECTED_CALC_SOCIAL_TITLE);
    assert.equal(byProperty.get('og:url'), CALC_URL);
    assert.equal(byProperty.get('og:image'), EXPECTED_CALC_IMAGE_URL);
    assert.equal(byProperty.get('og:image:width'), '1200');
    assert.equal(byProperty.get('og:image:height'), '630');

    const alt = byProperty.get('og:image:alt') ?? '';
    assert.match(alt, /Indirect Cost Calculator/);
    assert.match(alt, /How much overhead can your grant pay\?/);
    assert.doesNotMatch(alt, /Donor Budget Checker/i);

    assert.equal(byName.get('twitter:card'), 'summary_large_image');
    assert.equal(byName.get('twitter:title'), EXPECTED_CALC_SOCIAL_TITLE);
    assert.equal(byName.get('twitter:image'), EXPECTED_CALC_IMAGE_URL);
  });

  it('defines canonical links with full addresses on both pages', () => {
    const mainHtml = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
    const calcHtml = fs.readFileSync(
      path.join(__dirname, '../docs/indirect-costs/index.html'),
      'utf8'
    );

    const mainHead = parseHeadMetaTags(mainHtml, 'docs/index.html');
    const calcHead = parseHeadMetaTags(calcHtml, 'docs/indirect-costs/index.html');

    assert.deepEqual(mainHead.canonicalLinks, [BASE_URL]);
    assert.deepEqual(calcHead.canonicalLinks, [CALC_URL]);
  });

  it('ships docs/sitemap.xml listing exactly the two pages and docs/robots.txt referencing it', () => {
    const sitemapPath = path.join(__dirname, '../docs/sitemap.xml');
    assert.ok(fs.existsSync(sitemapPath), 'Expected docs/sitemap.xml to exist');
    const sitemap = fs.readFileSync(sitemapPath, 'utf8');

    assert.match(sitemap, /xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
    const urlMatches = [...sitemap.matchAll(/<url\b[^>]*>[\s\S]*?<\/url>/gi)];
    const locMatches = [...sitemap.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
    assert.equal(urlMatches.length, 2, 'Expected exactly 2 <url> entries in sitemap.xml');
    assert.deepEqual(locMatches, [BASE_URL, CALC_URL]);

    const robotsPath = path.join(__dirname, '../docs/robots.txt');
    assert.ok(fs.existsSync(robotsPath), 'Expected docs/robots.txt to exist');
    const robots = fs.readFileSync(robotsPath, 'utf8');
    const lines = robots
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'));

    assert.ok(lines.includes('User-agent: *'), 'Expected User-agent: * in robots.txt');
    assert.ok(lines.includes('Allow: /'), 'Expected Allow: / in robots.txt');
    assert.ok(
      !lines.some((line) => /^Disallow:\s*\/$/i.test(line)),
      'Expected robots.txt not to disallow /'
    );
    assert.ok(
      lines.includes(`Sitemap: ${EXPECTED_SITEMAP_URL}`),
      `Expected Sitemap: ${EXPECTED_SITEMAP_URL} in robots.txt`
    );
  });
});
