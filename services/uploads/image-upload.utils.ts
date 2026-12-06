/**
 * Pure helpers for image upload validation + form payload assembly.
 * Kept dependency-free so they can be unit tested in isolation.
 */
import type { ImageUploadType } from './image-upload.types';

/** Maximum accepted ORIGINAL file size: 3 MB. */
export const IMAGE_UPLOAD_MAX_BYTES = 3 * 1024 * 1024;
export const IMAGE_UPLOAD_MAX_MB = 3;

/** Accepted MIME types: JPEG, PNG, WebP. */
export const IMAGE_UPLOAD_ACCEPTED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Accepted file extensions (fallback when the browser does not provide a MIME type). */
export const IMAGE_UPLOAD_ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

/** `accept` attribute value for <input type="file">. */
export const IMAGE_UPLOAD_ACCEPT_ATTRIBUTE =
  'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

/** Multipart field names required by POST /api/v1/admin/image-upload. */
export const IMAGE_UPLOAD_FILE_FIELD = 'image';
export const IMAGE_UPLOAD_TYPE_FIELD = 'type';

/** Minimal file shape needed for validation (works for File/Blob-like objects in tests). */
export interface UploadFileLike {
  name?: string;
  type?: string;
  size: number;
}

/** Human readable file size. */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function hasAcceptedExtension(name: string): boolean {
  const lower = name.toLowerCase();
  return IMAGE_UPLOAD_ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** True when the file is a JPEG, PNG or WebP image. */
export function isAcceptedImageType(file: UploadFileLike): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime) {
    return (IMAGE_UPLOAD_ACCEPTED_MIME_TYPES as readonly string[]).includes(mime);
  }
  // Browsers occasionally omit the MIME type; fall back to the file extension.
  return hasAcceptedExtension(file.name || '');
}

/**
 * Validate a selected image BEFORE uploading.
 * Returns `null` when valid, otherwise a user-facing error message.
 * Size check uses the ORIGINAL file size (not a re-encoded/compressed copy).
 */
export function validateImageFile(file: UploadFileLike): string | null {
  if (!file || typeof file.size !== 'number') {
    return 'No file was selected. Please choose a JPEG, PNG or WebP image.';
  }

  if (!isAcceptedImageType(file)) {
    const name = file.name ? ` "${file.name}"` : '';
    const found = file.type ? ` (${file.type})` : '';
    return `Unsupported file type${name}${found}. Please choose a JPEG, PNG or WebP image.`;
  }

  if (file.size === 0) {
    return 'The selected file is empty. Please choose a valid image.';
  }

  if (file.size > IMAGE_UPLOAD_MAX_BYTES) {
    return `Image is ${formatFileSize(file.size)}. Maximum allowed size is ${IMAGE_UPLOAD_MAX_MB} MB.`;
  }

  return null;
}

/**
 * Build the multipart body for POST /api/v1/admin/image-upload.
 * Fields: `image` (the file) + `type` (`category` | `product`).
 * NOTE: never set Content-Type manually — the browser/`httpClient`
 * adds `multipart/form-data` with the correct boundary.
 */
export function buildImageUploadFormData(file: Blob & { name?: string }, type: ImageUploadType): FormData {
  const formData = new FormData();
  const filename = typeof file.name === 'string' && file.name ? file.name : 'image';
  formData.append(IMAGE_UPLOAD_FILE_FIELD, file, filename);
  formData.append(IMAGE_UPLOAD_TYPE_FIELD, type);
  return formData;
}

/**
 * Resolve which image URL to persist.
 * Priority: uploaded image (highest) > manual URL > fallback.
 */
export function resolveUploadedOrManualImage(
  uploadedUrl: string | null | undefined,
  manualUrl: string | null | undefined,
  fallbackUrl?: string | null
): string {
  const uploaded = (uploadedUrl ?? '').trim();
  if (uploaded) return uploaded;
  const manual = (manualUrl ?? '').trim();
  if (manual) return manual;
  return (fallbackUrl ?? '').trim();
}

/** Options for assembling the Product API `images` array. */
export interface BuildProductImagesOptions {
  /** URL returned by ImageKit upload (`data.url`); highest priority. */
  uploadedUrl?: string | null;
  /** Manually entered image URL. */
  manualUrl?: string | null;
  /** Fallback when neither uploaded nor manual image is provided. */
  fallbackUrl?: string | null;
  /**
   * Existing `images` array from the backend. Only entries NOT being edited
   * are preserved. The first entry corresponds to the editable "primary"
   * image field; any additional entries (index 1+) are carried through so
   * they are not accidentally removed.
   */
  existingImages?: readonly (string | null | undefined)[] | null;
}

/**
 * Build the `images: string[]` array for the Product API.
 * - uploaded image takes priority over the manual URL
 * - the primary (first) image comes from uploaded > manual > existing-first > fallback
 * - any extra pre-existing images (index 1+) are preserved
 * - always returns string[] (never a plain string)
 */
export function buildProductImages(options: BuildProductImagesOptions): string[] {
  const { uploadedUrl, manualUrl, fallbackUrl, existingImages } = options;

  const existing = (existingImages ?? [])
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .filter((value) => value.length > 0);

  const primaryFromExisting = existing.length > 0 ? existing[0] : undefined;

  const first = resolveUploadedOrManualImage(
    uploadedUrl,
    manualUrl ?? primaryFromExisting,
    fallbackUrl
  );

  // Preserve every pre-existing image except the one being replaced as primary.
  const rest = existing
    .slice(1)
    .filter((value) => value !== first);

  return first ? [first, ...rest] : [...rest];
}

/**
 * Build the Category API `image` value.
 * uploaded image takes priority over manual URL; falls back when neither is set.
 */
export function buildCategoryImage(
  uploadedUrl: string | null | undefined,
  manualUrl: string | null | undefined,
  fallbackUrl?: string | null
): string {
  return resolveUploadedOrManualImage(uploadedUrl, manualUrl, fallbackUrl);
}
