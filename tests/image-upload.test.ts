/**
 * Unit tests for pure image-upload logic (no backend / no DOM).
 * Run with: node --test tests/
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  IMAGE_UPLOAD_MAX_BYTES,
  IMAGE_UPLOAD_MAX_MB,
  IMAGE_UPLOAD_ACCEPTED_MIME_TYPES,
  IMAGE_UPLOAD_ACCEPT_ATTRIBUTE,
  IMAGE_UPLOAD_FILE_FIELD,
  IMAGE_UPLOAD_TYPE_FIELD,
  buildCategoryImage,
  buildImageUploadFormData,
  buildProductImages,
  formatFileSize,
  isAcceptedImageType,
  resolveUploadedOrManualImage,
  validateImageFile,
} from '../services/uploads/image-upload.utils.ts';

const KB = 1024;
const MB = 1024 * 1024;

// ---------- constants ----------
test('max size is 3 MB', () => {
  assert.equal(IMAGE_UPLOAD_MAX_MB, 3);
  assert.equal(IMAGE_UPLOAD_MAX_BYTES, 3 * MB);
});

test('accepted types are JPEG, PNG, WebP', () => {
  assert.deepEqual([...IMAGE_UPLOAD_ACCEPTED_MIME_TYPES], ['image/jpeg', 'image/png', 'image/webp']);
  assert.match(IMAGE_UPLOAD_ACCEPT_ATTRIBUTE, /image\/jpeg/);
  assert.match(IMAGE_UPLOAD_ACCEPT_ATTRIBUTE, /image\/png/);
  assert.match(IMAGE_UPLOAD_ACCEPT_ATTRIBUTE, /image\/webp/);
});

test('multipart field names match backend contract', () => {
  assert.equal(IMAGE_UPLOAD_FILE_FIELD, 'image');
  assert.equal(IMAGE_UPLOAD_TYPE_FIELD, 'type');
});

// ---------- validation ----------
test('accepts jpeg/png/webp (mime)', () => {
  for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
    assert.equal(isAcceptedImageType({ name: 'x', type, size: 1 }), true, type);
  }
});

test('accepts .jpg/.jpeg/.png/.webp by extension when mime missing', () => {
  for (const name of ['a.jpg', 'a.jpeg', 'a.png', 'a.webp', 'A.JPG', 'a.PNG']) {
    assert.equal(isAcceptedImageType({ name, type: '', size: 1 }), true, name);
  }
});

test('rejects invalid file types (gif, svg, pdf, bmp, unknown, no extension)', () => {
  for (const file of [
    { name: 'a.gif', type: 'image/gif' },
    { name: 'a.svg', type: 'image/svg+xml' },
    { name: 'a.pdf', type: 'application/pdf' },
    { name: 'a.bmp', type: 'image/bmp' },
    { name: 'a.png', type: 'image/gif' }, // mime wins
    { name: 'a', type: '' },
    { name: 'a.txt', type: 'text/plain' },
  ]) {
    assert.equal(isAcceptedImageType({ ...file, size: 1 }), false, JSON.stringify(file));
    assert.ok(validateImageFile({ ...file, size: 1 })?.includes('Unsupported file type'));
  }
});

test('original size up to 3 MB accepted; over 3 MB rejected', () => {
  assert.equal(validateImageFile({ name: 'a.png', type: 'image/png', size: IMAGE_UPLOAD_MAX_BYTES }), null);
  assert.equal(validateImageFile({ name: 'a.png', type: 'image/png', size: 1 }), null);
  const tooBig = validateImageFile({ name: 'a.png', type: 'image/png', size: IMAGE_UPLOAD_MAX_BYTES + 1 });
  assert.ok(tooBig && tooBig.includes(`${IMAGE_UPLOAD_MAX_MB} MB`));
  const wayTooBig = validateImageFile({ name: 'a.webp', type: 'image/webp', size: 10 * MB });
  assert.ok(wayTooBig && wayTooBig.includes('Maximum allowed size'));
});

test('empty (0 byte) file rejected', () => {
  assert.ok(validateImageFile({ name: 'a.png', type: 'image/png', size: 0 })?.includes('empty'));
});

test('invalid type checked before size', () => {
  const msg = validateImageFile({ name: 'a.gif', type: 'image/gif', size: 100 * MB });
  assert.ok(msg?.includes('Unsupported file type'));
});

test('formatFileSize', () => {
  assert.equal(formatFileSize(0), '0 B');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2 * KB), '2.0 KB');
  assert.equal(formatFileSize(2 * MB), '2.00 MB');
});

// ---------- FormData construction ----------
test('buildImageUploadFormData appends image + type=category', () => {
  const file = new File(['hello'], 'photo.png', { type: 'image/png' });
  const fd = buildImageUploadFormData(file, 'category');
  assert.equal(fd.get(IMAGE_UPLOAD_TYPE_FIELD), 'category');
  const img = fd.get(IMAGE_UPLOAD_FILE_FIELD);
  assert.ok(img instanceof File);
  assert.equal((img as File).name, 'photo.png');
  assert.equal((img as File).type, 'image/png');
  assert.equal((img as File).size, 5);
});

test('buildImageUploadFormData appends image + type=product', () => {
  const file = new File(['x'], 'tile.webp', { type: 'image/webp' });
  const fd = buildImageUploadFormData(file, 'product');
  assert.equal(fd.get(IMAGE_UPLOAD_TYPE_FIELD), 'product');
  assert.ok(fd.get(IMAGE_UPLOAD_FILE_FIELD) instanceof File);
});

// ---------- uploaded vs manual priority ----------
test('uploaded image takes priority over manual URL', () => {
  assert.equal(
    resolveUploadedOrManualImage('https://ik.example/uploaded.png', 'https://manual.example/x.png', 'FB'),
    'https://ik.example/uploaded.png'
  );
});

test('manual URL used when no upload', () => {
  assert.equal(resolveUploadedOrManualImage(null, 'https://manual.example/x.png', 'FB'), 'https://manual.example/x.png');
  assert.equal(resolveUploadedOrManualImage('', 'https://manual.example/x.png', 'FB'), 'https://manual.example/x.png');
  assert.equal(resolveUploadedOrManualImage(undefined, '  https://manual.example/x.png  ', 'FB'), 'https://manual.example/x.png');
});

test('upload works without manual URL', () => {
  assert.equal(resolveUploadedOrManualImage('https://ik.example/u.png', '', 'FB'), 'https://ik.example/u.png');
});

test('fallback when neither provided', () => {
  assert.equal(resolveUploadedOrManualImage(null, '', 'FALLBACK'), 'FALLBACK');
  assert.equal(resolveUploadedOrManualImage(null, null, 'FALLBACK'), 'FALLBACK');
  assert.equal(resolveUploadedOrManualImage('', '   ', 'FALLBACK'), 'FALLBACK');
});

// ---------- Category payload ----------
test('buildCategoryImage priority + fallback', () => {
  assert.equal(buildCategoryImage('U', 'M', 'F'), 'U');
  assert.equal(buildCategoryImage(null, 'M', 'F'), 'M');
  assert.equal(buildCategoryImage(null, '', 'F'), 'F');
});

// ---------- Product images array ----------
test('buildProductImages returns string[] (never a plain string)', () => {
  const r = buildProductImages({ uploadedUrl: 'U', manualUrl: 'M', fallbackUrl: 'F', existingImages: [] });
  assert.ok(Array.isArray(r));
  assert.ok(r.every((x) => typeof x === 'string'));
  assert.deepEqual(r, ['U']);
});

test('product uploaded image takes priority over manual', () => {
  assert.deepEqual(buildProductImages({ uploadedUrl: 'U', manualUrl: 'M', fallbackUrl: 'F' }), ['U']);
});

test('product manual URL works without upload', () => {
  assert.deepEqual(buildProductImages({ manualUrl: 'M', fallbackUrl: 'F' }), ['M']);
});

test('product upload works without manual URL', () => {
  assert.deepEqual(buildProductImages({ uploadedUrl: 'U', manualUrl: '', fallbackUrl: 'F' }), ['U']);
});

test('product fallback image when neither provided', () => {
  assert.deepEqual(buildProductImages({ manualUrl: '', fallbackUrl: 'F' }), ['F']);
  assert.deepEqual(buildProductImages({ fallbackUrl: 'F', existingImages: [] }), ['F']);
});

test('extra pre-existing product images are preserved, not replaced', () => {
  const existing = ['a', 'b', 'c'];
  // editing primary a; rest preserved
  assert.deepEqual(
    buildProductImages({ manualUrl: 'a', fallbackUrl: 'F', existingImages: existing }),
    ['a', 'b', 'c']
  );
  // uploaded replaces ONLY primary; b + c preserved
  assert.deepEqual(
    buildProductImages({ uploadedUrl: 'U', manualUrl: 'a', fallbackUrl: 'F', existingImages: existing }),
    ['U', 'b', 'c']
  );
  // manual edit of primary; b + c preserved
  assert.deepEqual(
    buildProductImages({ manualUrl: 'x', fallbackUrl: 'F', existingImages: existing }),
    ['x', 'b', 'c']
  );
});

test('no duplicate of new primary in preserved list', () => {
  const r = buildProductImages({ manualUrl: 'b', fallbackUrl: 'F', existingImages: ['a', 'b', 'c'] });
  // primary moved to front; original b removed from rest (already sliced off index0), no dup
  assert.deepEqual(r, ['b', 'c']);
});

test('preserved entries trimmed + empties dropped', () => {
  const r = buildProductImages({ manualUrl: 'a', fallbackUrl: 'F', existingImages: ['a', ' b ', '', null, 'c'] });
  assert.deepEqual(r, ['a', 'b', 'c']);
});

test('empty optional image behavior: no upload + no manual + no fallback => empty array', () => {
  assert.deepEqual(buildProductImages({ manualUrl: '', fallbackUrl: '', existingImages: [] }), []);
});
