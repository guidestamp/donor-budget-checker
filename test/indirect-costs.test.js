import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  calculateIndirectCosts,
  parseCalculatorNumber,
  STARTER_PACK_URL,
  STRINGS,
} from '../docs/indirect-costs/calculator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'https://donor-budget-checker.pages.dev/';
const CALC_URL = `${BASE_URL}indirect-costs/`;
const CALC_PREVIEW_IMAGE_URL = `${CALC_URL}preview.png`;
const EXPECTED_CALC_SOCIAL_TITLE = 'Free indirect cost calculator for NGO grants';
const EXPECTED_CALC_IMAGE_ALT =
  'Indirect Cost Calculator — How much overhead can your grant pay? (English and Arabic)';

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

function parseHeadMetaTags(html) {
  const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  assert.ok(headMatch, 'Expected <head> section');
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

  const titleMatch = head.match(/<title>([\s\S]*?)<\/title>/i);
  return { byProperty, byName, canonicalLinks, title: titleMatch ? titleMatch[1].trim() : '' };
}

function extractTokens(str) {
  return [...String(str).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

function collectStrings(node, out = []) {
  if (typeof node === 'string') {
    out.push(node);
  } else if (Array.isArray(node)) {
    for (const item of node) {
      collectStrings(item, out);
    }
  } else if (node && typeof node === 'object') {
    for (const value of Object.values(node)) {
      collectStrings(value, out);
    }
  }
  return out;
}

describe('Indirect cost calculator formulas', () => {
  it('Base A: 100,000 at 7% gives 7,000 and ceiling 107,000 gives 100,000', () => {
    const out = calculateIndirectCosts({
      base: 'A',
      directCosts: 100000,
      ratePct: 7,
      grantCeiling: 107000,
      chargedOverhead: 8500,
    });
    assert.equal(out.ok, true);
    assert.equal(out.result.allowedOverhead, 7000);
    assert.equal(out.result.totalBudget, 107000);
    assert.equal(out.result.maxDirectUnderCeiling, 100000);
    assert.equal(out.result.overheadDifference, 1500);

    const under = calculateIndirectCosts({
      base: 'A',
      directCosts: 100000,
      ratePct: 7,
      chargedOverhead: 6000,
    });
    assert.equal(under.result.overheadDifference, -1000);
    assert.equal(under.result.maxDirectUnderCeiling, null);

    const exact = calculateIndirectCosts({
      base: 'A',
      directCosts: 100000,
      ratePct: 7,
      chargedOverhead: 7000,
    });
    assert.equal(exact.result.overheadDifference, 0);

    const omitted = calculateIndirectCosts({
      base: 'A',
      directCosts: 100000,
      ratePct: 7,
    });
    assert.equal(omitted.result.overheadDifference, null);
    assert.equal(omitted.result.maxDirectUnderCeiling, null);
  });

  it('Base B: 100,000 with 20,000 excluded at 10% gives 8,000 and ceiling 108,000 gives 100,000', () => {
    const out = calculateIndirectCosts({
      base: 'B',
      directCosts: 100000,
      excludedCosts: 20000,
      ratePct: 10,
      grantCeiling: 108000,
    });
    assert.equal(out.ok, true);
    assert.equal(out.result.allowedOverhead, 8000);
    assert.equal(out.result.totalBudget, 108000);
    assert.equal(out.result.maxDirectUnderCeiling, 100000);
    assert.equal(out.result.ceilingCappedByExclusions, false);

    // When ceiling is not above excluded costs, highest direct cost equals the ceiling.
    const below = calculateIndirectCosts({
      base: 'B',
      directCosts: 100000,
      excludedCosts: 20000,
      ratePct: 10,
      grantCeiling: 15000,
    });
    assert.equal(below.ok, true);
    assert.equal(below.result.maxDirectUnderCeiling, 15000);
    assert.equal(below.result.ceilingCappedByExclusions, true);

    const equal = calculateIndirectCosts({
      base: 'B',
      directCosts: 100000,
      excludedCosts: 20000,
      ratePct: 10,
      grantCeiling: 20000,
    });
    assert.equal(equal.ok, true);
    assert.equal(equal.result.maxDirectUnderCeiling, 20000);
    assert.equal(equal.result.ceilingCappedByExclusions, true);
  });

  it('Base C: 93,000 at 7% gives 7,000 and ceiling 100,000 gives 93,000', () => {
    const out = calculateIndirectCosts({
      base: 'C',
      directCosts: 93000,
      ratePct: 7,
      grantCeiling: 100000,
    });
    assert.equal(out.ok, true);
    assert.equal(out.result.allowedOverhead, 7000);
    assert.equal(out.result.totalBudget, 100000);
    assert.equal(out.result.maxDirectUnderCeiling, 93000);
  });

  it('ignores excluded costs when Base A or Base C is selected', () => {
    const baseA = calculateIndirectCosts({
      base: 'A',
      directCosts: 100000,
      excludedCosts: 20000,
      ratePct: 7,
      grantCeiling: 107000,
    });
    assert.equal(baseA.ok, true);
    assert.equal(baseA.result.excludedCosts, 0);
    assert.equal(baseA.result.allowedOverhead, 7000);

    const baseC = calculateIndirectCosts({
      base: 'C',
      directCosts: 93000,
      excludedCosts: 50000,
      ratePct: 7,
      grantCeiling: 100000,
    });
    assert.equal(baseC.ok, true);
    assert.equal(baseC.result.excludedCosts, 0);
    assert.equal(baseC.result.allowedOverhead, 7000);
  });

  it('parses formatted strings, percentages, Arabic-Indic digits, and 0% rates', () => {
    assert.deepEqual(parseCalculatorNumber('100,000'), { empty: false, valid: true, value: 100000 });
    assert.deepEqual(parseCalculatorNumber('7%', { allowPercent: true }), {
      empty: false,
      valid: true,
      value: 7,
    });
    assert.deepEqual(parseCalculatorNumber('7,5', { allowPercent: true }), {
      empty: false,
      valid: true,
      value: 7.5,
    });
    assert.deepEqual(parseCalculatorNumber('١٠٠٬٠٠٠'), { empty: false, valid: true, value: 100000 });
    assert.deepEqual(parseCalculatorNumber('٧٪', { allowPercent: true }), {
      empty: false,
      valid: true,
      value: 7,
    });

    for (const base of ['A', 'B', 'C']) {
      const zeroRate = calculateIndirectCosts({
        base,
        directCosts: '100,000',
        excludedCosts: '20,000',
        ratePct: '0%',
        grantCeiling: '100,000',
      });
      assert.equal(zeroRate.ok, true);
      assert.equal(zeroRate.result.allowedOverhead, 0);
      assert.equal(zeroRate.result.totalBudget, 100000);
      assert.equal(zeroRate.result.maxDirectUnderCeiling, 100000);
    }
  });
});

describe('Indirect cost calculator validation messages', () => {
  it('shows a clear message and no result for a negative number', () => {
    const cases = [
      { base: 'A', directCosts: -100, ratePct: 7 },
      { base: 'B', directCosts: 100000, excludedCosts: -50, ratePct: 10 },
      { base: 'A', directCosts: 100000, ratePct: 7, grantCeiling: -1000 },
      { base: 'A', directCosts: 100000, ratePct: 7, chargedOverhead: -10 },
    ];
    for (const input of cases) {
      const enOut = calculateIndirectCosts(input, 'en');
      assert.equal(enOut.ok, false);
      assert.equal(enOut.result, null);
      assert.equal(enOut.errorCode, 'negative_number');
      assert.match(enOut.message, /negative/i);

      const arOut = calculateIndirectCosts(input, 'ar');
      assert.equal(arOut.ok, false);
      assert.equal(arOut.result, null);
      assert.equal(arOut.errorCode, 'negative_number');
      assert.match(arOut.message, /[\u0600-\u06FF]/);
    }
  });

  it('shows a clear message and no result for a rate under 0', () => {
    for (const ratePct of [-1, -0.01]) {
      const enOut = calculateIndirectCosts({ base: 'A', directCosts: 100000, ratePct }, 'en');
      assert.equal(enOut.ok, false);
      assert.equal(enOut.result, null);
      assert.equal(enOut.errorCode, 'invalid_rate');
      assert.match(enOut.message, /0.*100/);

      const arOut = calculateIndirectCosts({ base: 'A', directCosts: 100000, ratePct }, 'ar');
      assert.equal(arOut.ok, false);
      assert.equal(arOut.result, null);
      assert.equal(arOut.errorCode, 'invalid_rate');
      assert.match(arOut.message, /[\u0600-\u06FF]/);
    }
  });

  it('shows a clear message and no result for a rate from 100 up', () => {
    for (const ratePct of [100, 125]) {
      const enOut = calculateIndirectCosts({ base: 'C', directCosts: 100000, ratePct }, 'en');
      assert.equal(enOut.ok, false);
      assert.equal(enOut.result, null);
      assert.equal(enOut.errorCode, 'invalid_rate');
      assert.match(enOut.message, /0.*100/);

      const arOut = calculateIndirectCosts({ base: 'C', directCosts: 100000, ratePct }, 'ar');
      assert.equal(arOut.ok, false);
      assert.equal(arOut.result, null);
      assert.equal(arOut.errorCode, 'invalid_rate');
      assert.match(arOut.message, /[\u0600-\u06FF]/);
    }
  });

  it('shows a clear message and no result for exclusions above direct costs', () => {
    const input = { base: 'B', directCosts: 50000, excludedCosts: 60000, ratePct: 10 };
    const enOut = calculateIndirectCosts(input, 'en');
    assert.equal(enOut.ok, false);
    assert.equal(enOut.result, null);
    assert.equal(enOut.errorCode, 'exclusions_exceed_direct');
    assert.match(enOut.message, /excluded.*direct/i);

    const arOut = calculateIndirectCosts(input, 'ar');
    assert.equal(arOut.ok, false);
    assert.equal(arOut.result, null);
    assert.equal(arOut.errorCode, 'exclusions_exceed_direct');
    assert.match(arOut.message, /[\u0600-\u06FF]/);
  });
});

describe('Indirect cost calculator page, links, i18n, and metadata', () => {
  it('defines link preview tags, own title and URL, CSP safety, and cross-links', () => {
    const mainHtml = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
    const calcHtml = fs.readFileSync(
      path.join(__dirname, '../docs/indirect-costs/index.html'),
      'utf8'
    );
    const calcJs = fs.readFileSync(
      path.join(__dirname, '../docs/indirect-costs/calculator.js'),
      'utf8'
    );

    const mainHead = parseHeadMetaTags(mainHtml);
    const calcHead = parseHeadMetaTags(calcHtml);

    assert.ok(calcHead.title.length > 0);
    assert.notEqual(calcHead.title, mainHead.title);

    assert.equal(calcHead.byProperty.get('og:type'), 'website');
    assert.equal(calcHead.byProperty.get('og:title'), EXPECTED_CALC_SOCIAL_TITLE);
    assert.ok(calcHead.byProperty.get('og:description').length > 0);
    assert.equal(calcHead.byProperty.get('og:url'), CALC_URL);
    assert.equal(calcHead.byProperty.get('og:image'), CALC_PREVIEW_IMAGE_URL);
    assert.equal(calcHead.byProperty.get('og:image:width'), '1200');
    assert.equal(calcHead.byProperty.get('og:image:height'), '630');
    assert.equal(calcHead.byProperty.get('og:image:alt'), EXPECTED_CALC_IMAGE_ALT);

    assert.equal(calcHead.byName.get('twitter:card'), 'summary_large_image');
    assert.equal(calcHead.byName.get('twitter:title'), EXPECTED_CALC_SOCIAL_TITLE);
    assert.ok(calcHead.byName.get('twitter:description').length > 0);
    assert.equal(calcHead.byName.get('twitter:image'), CALC_PREVIEW_IMAGE_URL);

    assert.deepEqual(mainHead.canonicalLinks, [BASE_URL]);
    assert.deepEqual(calcHead.canonicalLinks, [CALC_URL]);

    // Cross-links between both pages.
    assert.match(mainHtml, /href="\.\/indirect-costs\/"/);
    assert.match(calcHtml, /href="\.\.\/"/);

    // Language switch, Starter Pack link, own module script, and zero inline/external scripts or fonts.
    assert.match(calcHtml, /data-lang="en"/);
    assert.match(calcHtml, /data-lang="ar"/);
    assert.match(calcHtml, /<script type="module" src="\.\/calculator\.js"><\/script>/);
    assert.doesNotMatch(calcHtml, /<script(?![^>]*\bsrc=)[^>]*>/i);
    assert.doesNotMatch(calcHtml, /<script[^>]*\bsrc="https?:/i);
    assert.doesNotMatch(calcHtml, /fonts\.googleapis\.com/i);
    assert.doesNotMatch(calcHtml, /fonts\.gstatic\.com/i);
    assert.ok(calcHtml.includes(STARTER_PACK_URL));
    assert.equal(STARTER_PACK_URL, 'https://moalsarafandi.gumroad.com/l/ngo-finance');
    assert.match(calcJs, /localStorage\.getItem/);
    assert.match(calcJs, /localStorage\.setItem/);
  });

  it('maintains EN/AR parity, Western digits, neutral wording, and agreement disclaimer', () => {
    function compareNodes(enNode, arNode, keyPath) {
      if (typeof enNode === 'string') {
        assert.equal(typeof arNode, 'string', `Expected string at ${keyPath}`);
        assert.ok(arNode.trim().length > 0, `Empty Arabic string at ${keyPath}`);
        assert.doesNotMatch(
          arNode,
          /[٠-٩٪]/,
          `Unexpected Eastern Arabic digit or percent sign at ${keyPath}: "${arNode}"`
        );
        assert.deepEqual(
          extractTokens(arNode),
          extractTokens(enNode),
          `Placeholder mismatch at ${keyPath}`
        );
        return;
      }
      assert.ok(enNode && typeof enNode === 'object' && arNode && typeof arNode === 'object');
      const enKeys = Object.keys(enNode).sort();
      const arKeys = Object.keys(arNode).sort();
      assert.deepEqual(arKeys, enKeys, `Key mismatch at ${keyPath}`);
      for (const key of enKeys) {
        compareNodes(enNode[key], arNode[key], `${keyPath}.${key}`);
      }
    }

    compareNodes(STRINGS.en, STRINGS.ar, 'calc');

    for (const str of collectStrings(STRINGS.en)) {
      assert.doesNotMatch(str, /\b(compliant|eligible|approved)\b/i, `Forbidden wording: "${str}"`);
    }
    for (const str of collectStrings(STRINGS.ar)) {
      assert.doesNotMatch(
        str,
        /(ممتثل|ممتثلة|مؤهل|مؤهلة|معتمد|معتمدة|موافق عليه|موافق عليها)/,
        `Forbidden Arabic wording: "${str}"`
      );
    }

    assert.match(STRINGS.en.disclaimer.title, /grant agreement/i);
    assert.match(STRINGS.en.disclaimer.title, /base/i);
    assert.match(STRINGS.ar.disclaimer.title, /اتفاقية المنحة/);
    assert.match(STRINGS.ar.disclaimer.title, /أساس/);
  });
});
