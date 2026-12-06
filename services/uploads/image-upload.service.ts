import { httpClient, type ApiResponse } from '@/lib/http';
import type { ImageUploadData, ImageUploadType } from './image-upload.types';
import { buildImageUploadFormData } from './image-upload.utils';

/**
 * Admin image upload (ImageKit-backed).
 *
 * Reuses the shared `httpClient`:
 *  - same base URL (`API_CONFIG.BASE_URL`, `/api/v1` prefix)
 *  - `credentials: 'include'` → admin HttpOnly session cookie is sent automatically
 *  - `FormData` bodies are passed through untouched (no manual Content-Type;
 *    the browser sets `multipart/form-data` with the correct boundary)
 *
 * Endpoint: POST /api/v1/admin/image-upload
 */
export const IMAGE_UPLOAD_ENDPOINT = '/admin/image-upload';
/** Uploads can take longer than the default 15s timeout. */
export const IMAGE_UPLOAD_TIMEOUT_MS = 60_000;

export const imageUploadService = {
  /**
   * Upload an image file.
   *
   * Request: `multipart/form-data`
   *   - `image`: the selected file (JPEG/PNG/WebP, <= 3 MB, validated client-side)
   *   - `type`: `category` | `product`
   *
   * Success: `ApiResponse<ImageUploadData>` — use `data.url` as the saved image URL.
   * Failure: throws `ApiError` (non-2xx / network / timeout) with a useful `message`.
   */
  async uploadImage(file: File, type: ImageUploadType): Promise<ApiResponse<ImageUploadData>> {
    const formData = buildImageUploadFormData(file, type);
    return httpClient.post<ApiResponse<ImageUploadData>>(IMAGE_UPLOAD_ENDPOINT, formData, {
      timeout: IMAGE_UPLOAD_TIMEOUT_MS,
    });
  },
};

export default imageUploadService;
