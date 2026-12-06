/**
 * Unit tests for admin product share helpers. Run: node --test tests/
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildNativeSharePayload,
  buildShareMessage,
  buildWhatsAppHref,
  copyToClipboard,
  getPublicProductUrl,
  getPublicSiteBaseUrl,
  getShareTitle,
  isProductShareable,
  PUBLIC_PRODUCT_ROUTE_PREFIX,
  shareDisabledReason,
} from '../lib/product-share.ts';

const published = { name: 'RK Carrara White', slug: 'rk-carrara-white', image: 'x.webp', published: true, active: true };

// ---------- route + base ----------
test('storefront route prefix is /products', () => {
  assert.equal(PUBLIC_PRODUCT_ROUTE_PREFIX, '/products');
});

test('public base URL from NEXT_PUBLIC_STOREFRONT_URL, trailing slashes stripped', () => {
  const prev = process.env.NEXT_PUBLIC_STOREFRONT_URL;
  const prevSite = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    delete process.env.NEXT_PUBLIC_STOREFRONT_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    assert.equal(getPublicSiteBaseUrl(), '');
    process.env.NEXT_PUBLIC_STOREFRONT_URL = 'https://rktileslucknow.com/';
    assert.equal(getPublicSiteBaseUrl(), 'https://rktileslucknow.com');
    delete process.env.NEXT_PUBLIC_STOREFRONT_URL;
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    assert.equal(getPublicSiteBaseUrl(), 'https://example.com');
  } finally {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_STOREFRONT_URL; else process.env.NEXT_PUBLIC_STOREFRONT_URL = prev;
    if (prevSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL; else process.env.NEXT_PUBLIC_SITE_URL = prevSite;
  }
});

test('NOT using backend API URL or admin origin as base', () => {
  // We only read storefront vars, never NEXT_PUBLIC_API_URL.
  const prev = process.env.NEXT_PUBLIC_API_URL;
  const prevStore = process.env.NEXT_PUBLIC_STOREFRONT_URL;
  const prevSite = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:5000/api/v1';
    delete process.env.NEXT_PUBLIC_STOREFRONT_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    assert.equal(getPublicSiteBaseUrl(), '');
  } finally {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_API_URL; else process.env.NEXT_PUBLIC_API_URL = prev;
    if (prevStore === undefined) delete process.env.NEXT_PUBLIC_STOREFRONT_URL; else process.env.NEXT_PUBLIC_STOREFRONT_URL = prevStore;
    if (prevSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL; else process.env.NEXT_PUBLIC_SITE_URL = prevSite;
  }
});

// ---------- public product URL ----------
test('absolute public URL: <base>/products/<slug>', () => {
  assert.equal(
    getPublicProductUrl(published, 'https://rktileslucknow.com'),
    'https://rktileslucknow.com/products/rk-carrara-white'
  );
});

test('slug is URL-encoded; base trailing slash stripped', () => {
  assert.equal(
    getPublicProductUrl({ slug: 'a b/c' }, 'https://x.com/'),
    'https://x.com/products/a%20b%2Fc'
  );
});

test('no slug -> empty string (cannot generate public URL)', () => {
  assert.equal(getPublicProductUrl({ slug: '' }, 'https://x.com'), '');
  assert.equal(getPublicProductUrl({}, 'https://x.com'), '');
});

test('no base -> public /products/<slug> path, NOT admin origin', () => {
  assert.equal(getPublicProductUrl(published, ''), '/products/rk-carrara-white');
});

test('not an admin/dealer/backend URL', () => {
  const url = getPublicProductUrl(published, 'https://rktileslucknow.com');
  assert.ok(!url.includes('/admin'));
  assert.ok(!url.includes('/dealer'));
  assert.ok(!url.includes('/api/v1'));
  assert.ok(!url.includes('localhost:3100'));
});

// ---------- shareability (visibility) ----------
test('published product is shareable', () => {
  assert.equal(isProductShareable(published), true);
});

test('unpublished/hidden product is NOT shareable', () => {
  assert.equal(isProductShareable({ ...published, published: false }), false);
});

test('no slug -> not shareable', () => {
  assert.equal(isProductShareable({ ...published, slug: '' }), false);
});

test('shareDisabledReason explains unpublished', () => {
  assert.match(shareDisabledReason({ ...published, published: false }), /not published/i);
  assert.equal(shareDisabledReason(published), '');
});

// ---------- messages ----------
test('title falls back', () => {
  assert.equal(getShareTitle({ name: '  ' }), 'RK Tiles product');
  assert.equal(getShareTitle({ name: ' X ' }), 'X');
});

test('message = name + public URL', () => {
  const msg = buildShareMessage(published, 'https://rktileslucknow.com');
  assert.equal(msg, 'RK Carrara White\nhttps://rktileslucknow.com/products/rk-carrara-white');
});

test('WhatsApp: official wa.me, name + URL, URL-encoded, (no phone)', () => {
  const href = buildWhatsAppHref(published, 'https://rktileslucknow.com');
  assert.ok(href.startsWith('https://wa.me/?text='));
  const text = decodeURIComponent(href.slice('https://wa.me/?text='.length));
  assert.equal(text, 'RK Carrara White\nhttps://rktileslucknow.com/products/rk-carrara-white');
});

test('native share payload', () => {
  const p = buildNativeSharePayload(published, 'https://rktileslucknow.com');
  assert.deepEqual(p, { title: 'RK Carrara White', text: 'RK Carrara White', url: 'https://rktileslucknow.com/products/rk-carrara-white' });
});

// ---------- clipboard ----------
test('copyToClipboard resolves boolean and never throws (no clipboard in this env)', async () => {
  const result = await copyToClipboard('hello');
  assert.equal(typeof result, 'boolean');
});
