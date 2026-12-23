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
  resolveCategoryImagePayload,
  resolveProductImagePayload,
  resolveUploadedOrManualImage,
  resolveVariantImagePayload,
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

// ---------- imageFileId / payload decision (product) ----------
const FALLBACK = 'https://example.com/default-fallback.jpg';
const TRANSFORMED_400 = 'https://ik.imagekit.io/demo/rk-tiles/products/rk-product-1.webp?tr=w-400,q-82,f-webp';
const CANONICAL = 'https://ik.imagekit.io/demo/rk-tiles/products/rk-product-1.webp';
const MANUAL = 'https://example.com/manual.jpg';

test('product create sends imageFileId when a new image is uploaded', () => {
  const payload = resolveProductImagePayload({
    isEditing: false,
    uploadedImage: { url: CANONICAL, fileId: 'file_123' },
    manualImageUrl: '',
    initialImageUrl: FALLBACK,
    fallbackUrl: FALLBACK,
    existingImages: [],
  });
  assert.deepEqual(payload, { images: [CANONICAL], imageFileId: 'file_123' });
});

test('product replacement sends the new imageFileId and preserves extra images', () => {
  const payload = resolveProductImagePayload({
    isEditing: true,
    uploadedImage: { url: 'https://ik.imagekit.io/demo/rk-tiles/products/new.webp', fileId: 'file_new' },
    manualImageUrl: TRANSFORMED_400,
    initialImageUrl: TRANSFORMED_400,
    fallbackUrl: FALLBACK,
    existingImages: [TRANSFORMED_400, 'https://ik.imagekit.io/demo/rk-tiles/products/extra.webp'],
  });
  assert.equal(payload.imageFileId, 'file_new');
  assert.deepEqual(payload.images, [
    'https://ik.imagekit.io/demo/rk-tiles/products/new.webp',
    'https://ik.imagekit.io/demo/rk-tiles/products/extra.webp',
  ]);
});

test('product edit without image replacement preserves original (omits images/imageFileId)', () => {
  const payload = resolveProductImagePayload({
    isEditing: true,
    uploadedImage: null,
    manualImageUrl: TRANSFORMED_400,
    initialImageUrl: TRANSFORMED_400,
    fallbackUrl: FALLBACK,
    existingImages: [TRANSFORMED_400],
  });
  assert.deepEqual(payload, {});
});

test('transformed listing URL cannot trigger false replacement on unchanged edit', () => {
  // Simulates admin opening a product whose list API returned a transformed URL,
  // then saving unrelated fields without touching the image.
  const payload = resolveProductImagePayload({
    isEditing: true,
    uploadedImage: null,
    manualImageUrl: TRANSFORMED_400, // form shows transformed URL
    initialImageUrl: TRANSFORMED_400, // same value loaded into form
    fallbackUrl: FALLBACK,
    existingImages: [TRANSFORMED_400],
  });
  assert.equal('images' in payload, false);
  assert.equal('imageFileId' in payload, false);
});

test('default fallback is not persisted as actual product image on create', () => {
  const payload = resolveProductImagePayload({
    isEditing: false,
    uploadedImage: null,
    manualImageUrl: FALLBACK,
    initialImageUrl: FALLBACK,
    fallbackUrl: FALLBACK,
    existingImages: [],
  });
  assert.deepEqual(payload, {});
});

test('existing manual image URL continues working on create', () => {
  const payload = resolveProductImagePayload({
    isEditing: false,
    uploadedImage: null,
    manualImageUrl: MANUAL,
    initialImageUrl: FALLBACK,
    fallbackUrl: FALLBACK,
    existingImages: [],
  });
  assert.deepEqual(payload, { images: [MANUAL] });
  assert.equal('imageFileId' in payload, false);
});

test('existing manual image URL change on edit sends images but no imageFileId', () => {
  const payload = resolveProductImagePayload({
    isEditing: true,
    uploadedImage: null,
    manualImageUrl: MANUAL,
    initialImageUrl: TRANSFORMED_400,
    fallbackUrl: FALLBACK,
    existingImages: [TRANSFORMED_400, 'https://ik.imagekit.io/demo/rk-tiles/products/extra.webp'],
  });
  assert.deepEqual(payload, { images: [MANUAL, 'https://ik.imagekit.io/demo/rk-tiles/products/extra.webp'] });
  assert.equal('imageFileId' in payload, false);
});

test('failed/cleared upload leaves no uploaded image payload (existing image preserved by omit)', () => {
  // Failed upload clears uploadedImage to null; unchanged edit should omit image fields.
  const payload = resolveProductImagePayload({
    isEditing: true,
    uploadedImage: null,
    manualImageUrl: CANONICAL,
    initialImageUrl: CANONICAL,
    fallbackUrl: FALLBACK,
    existingImages: [CANONICAL],
  });
  assert.deepEqual(payload, {});
});

// ---------- imageFileId / payload decision (category) ----------
test('category create sends imageFileId when a new image is uploaded', () => {
  const payload = resolveCategoryImagePayload({
    isEditing: false,
    uploadedImage: { url: CANONICAL, fileId: 'cat_file_1' },
    manualImageUrl: '',
    initialImageUrl: FALLBACK,
    fallbackUrl: FALLBACK,
  });
  assert.deepEqual(payload, { image: CANONICAL, imageFileId: 'cat_file_1' });
});

test('category replacement sends the new imageFileId', () => {
  const payload = resolveCategoryImagePayload({
    isEditing: true,
    uploadedImage: { url: 'https://ik.imagekit.io/demo/rk-tiles/categories/new.webp', fileId: 'cat_file_new' },
    manualImageUrl: CANONICAL,
    initialImageUrl: CANONICAL,
    fallbackUrl: FALLBACK,
  });
  assert.deepEqual(payload, {
    image: 'https://ik.imagekit.io/demo/rk-tiles/categories/new.webp',
    imageFileId: 'cat_file_new',
  });
});

test('category edit without image replacement preserves original (omits image/imageFileId)', () => {
  const payload = resolveCategoryImagePayload({
    isEditing: true,
    uploadedImage: null,
    manualImageUrl: CANONICAL,
    initialImageUrl: CANONICAL,
    fallbackUrl: FALLBACK,
  });
  assert.deepEqual(payload, {});
});

test('default fallback is not persisted as actual category image on create', () => {
  const payload = resolveCategoryImagePayload({
    isEditing: false,
    uploadedImage: null,
    manualImageUrl: FALLBACK,
    initialImageUrl: FALLBACK,
    fallbackUrl: FALLBACK,
  });
  assert.deepEqual(payload, {});
});

test('existing manual category URL continues working on create', () => {
  const payload = resolveCategoryImagePayload({
    isEditing: false,
    uploadedImage: null,
    manualImageUrl: MANUAL,
    initialImageUrl: FALLBACK,
    fallbackUrl: FALLBACK,
  });
  assert.deepEqual(payload, { image: MANUAL });
});

// ---------- variant image payload ----------
test('variant create: new upload sends imageUrl + imageFileId', () => {
  const payload = resolveVariantImagePayload({
    isEditing: false,
    uploadedImage: { url: 'https://ik.example/v.webp', fileId: 'v_file_1' },
    manualImageUrl: '',
    initialImageUrl: '',
  });
  assert.deepEqual(payload, { imageUrl: 'https://ik.example/v.webp', imageFileId: 'v_file_1' });
});

test('variant create: manual URL without upload sends imageUrl only', () => {
  const payload = resolveVariantImagePayload({
    isEditing: false,
    uploadedImage: null,
    manualImageUrl: 'https://example.com/variant.jpg',
    initialImageUrl: '',
  });
  assert.deepEqual(payload, { imageUrl: 'https://example.com/variant.jpg' });
});

test('variant edit: unchanged image omits fields (prevents false replacement)', () => {
  const payload = resolveVariantImagePayload({
    isEditing: true,
    uploadedImage: null,
    manualImageUrl: 'https://ik.example/transformed.webp?tr=w-400',
    initialImageUrl: 'https://ik.example/transformed.webp?tr=w-400',
  });
  assert.deepEqual(payload, {});
});

test('variant edit: manual URL change sends imageUrl only', () => {
  const payload = resolveVariantImagePayload({
    isEditing: true,
    uploadedImage: null,
    manualImageUrl: 'https://example.com/new-variant.jpg',
    initialImageUrl: 'https://ik.example/old.webp',
  });
  assert.deepEqual(payload, { imageUrl: 'https://example.com/new-variant.jpg' });
});

test('variant edit: cleared existing image sends empty imageUrl', () => {
  const payload = resolveVariantImagePayload({
    isEditing: true,
    uploadedImage: null,
    manualImageUrl: '',
    initialImageUrl: 'https://ik.example/old.webp',
    imageWasCleared: true,
  });
  assert.deepEqual(payload, { imageUrl: '' });
});

test('variant edit: new upload replaces image with fileId', () => {
  const payload = resolveVariantImagePayload({
    isEditing: true,
    uploadedImage: { url: 'https://ik.example/new.webp', fileId: 'new_file' },
    manualImageUrl: 'https://ik.example/old.webp',
    initialImageUrl: 'https://ik.example/old.webp',
  });
  assert.deepEqual(payload, { imageUrl: 'https://ik.example/new.webp', imageFileId: 'new_file' });
});
