/**
 * Image upload types for POST /admin/image-upload (ImageKit-backed backend).
 * The backend endpoint is `POST /api/v1/admin/image-upload`; base URL comes
 * from the shared `httpClient` (`API_CONFIG.BASE_URL` + `/api/v1`).
 */

/** Upload context understood by the backend. */
export type ImageUploadType = 'category' | 'product';

/** `data` payload returned by a successful upload. */
export interface ImageUploadData {
  /** Public hosted URL — use this value when saving category `image` / product `images`. */
  url: string;
  /** Alias for `url` returned by the backend. */
  imageUrl: string;
  /** ImageKit file id. */
  fileId: string;
  /** e.g. `jpg`, `png`, `webp`. */
  format: string;
  /** Size in bytes. */
  size: number;
  /** Pixel width. */
  width: number;
  /** Pixel height. */
  height: number;
}

/** Standard API envelope wrapping `ImageUploadData`. */
export interface ImageUploadResponse {
  success: boolean;
  message?: string;
  data: ImageUploadData;
}
