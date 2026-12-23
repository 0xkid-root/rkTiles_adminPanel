'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle, Loader2, Upload, X } from 'lucide-react';
import { ApiError } from '@/lib/http';
import { imageUploadService, type ImageUploadType } from '@/services/uploads';
import {
  IMAGE_UPLOAD_ACCEPT_ATTRIBUTE,
  IMAGE_UPLOAD_MAX_MB,
  formatFileSize,
  validateImageFile,
} from '@/services/uploads/image-upload.utils';

export interface UploadedImageValue {
  /** Public hosted URL returned by upload (data.url). */
  url: string;
  /** ImageKit fileId returned by upload (data.fileId). */
  fileId: string;
}

export interface ImageUploadFieldProps {
  /** Backend upload context: `category` or `product`. */
  type: ImageUploadType;
  /** Disable interaction (e.g. while the form is saving). */
  disabled?: boolean;
  /** Existing image URL to preview (edit mode). Does not count as a new upload. */
  initialPreviewUrl?: string | null;
  /**
   * Called with the uploaded image (url + fileId) after a successful upload,
   * or `null` when cleared/failed. Preferred over `onUploadedUrlChange`.
   */
  onUploadedImageChange?: (image: UploadedImageValue | null) => void;
  /** Called with the hosted URL (`data.url`) after a successful upload, or `null` when cleared/failed. */
  onUploadedUrlChange?: (url: string | null) => void;
  /** Called with `true` while the upload request is in flight. */
  onUploadingChange?: (uploading: boolean) => void;
  /** Extra helper text shown under the dropzone. */
  helperText?: string;
}

const DEFAULT_HELPER = `Optional. Drag & drop or browse. JPEG, PNG or WebP. Max ${IMAGE_UPLOAD_MAX_MB} MB.`;

function getUploadErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.isTimeout) return 'Upload timed out. Please try again.';
    if (err.isNetworkError) return 'Upload failed — could not reach the server. Please check your connection and retry.';
    if (err.status === 401 || err.status === 403) return 'Your admin session is not authorized to upload images. Please sign in again.';
    return err.message || 'Image upload failed. Please try again.';
  }
  if (err instanceof Error && err.message) return err.message;
  return 'Image upload failed. Please try again.';
}

/**
 * Optional image upload control.
 *
 * - drag-and-drop + browse
 * - JPEG / PNG / WebP only; original file size <= 3 MB (client-side check)
 * - immediate upload to POST /api/v1/admin/image-upload with `type`
 * - local + uploaded image preview, loading state, useful errors, retry
 *
 * Does NOT interfere with any existing form field (no `name`, all buttons
 * are `type="button"`, hidden file input has no name).
 */
export function ImageUploadField({
  type,
  disabled = false,
  initialPreviewUrl = null,
  onUploadedImageChange,
  onUploadedUrlChange,
  onUploadingChange,
  helperText = DEFAULT_HELPER,
}: ImageUploadFieldProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploadedFileId, setUploadedFileId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [initialCleared, setInitialCleared] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  // Cleanup on unmount: stop late state updates + revoke object URLs (no memory leaks).
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setInitialCleared(false);
  }, [initialPreviewUrl]);

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const emitUploadedImage = useCallback(
    (image: UploadedImageValue | null) => {
      onUploadedImageChange?.(image);
      onUploadedUrlChange?.(image?.url ?? null);
    },
    [onUploadedImageChange, onUploadedUrlChange]
  );

  const startUpload = useCallback(
    async (file: File) => {
      if (!mountedRef.current) return;
      setUploading(true);
      onUploadingChange?.(true);
      setError(null);
      setCanRetry(false);

      try {
        const res = await imageUploadService.uploadImage(file, type);
        const url = typeof res?.data?.url === 'string' ? res.data.url.trim() : '';
        const fileId = typeof res?.data?.fileId === 'string' ? res.data.fileId.trim() : '';
        if (!url) {
          throw new Error('Upload succeeded but no image URL was returned. Please try again.');
        }
        if (!fileId) {
          throw new Error('Upload succeeded but no image fileId was returned. Please try again.');
        }
        if (!mountedRef.current) return;
        setUploadedUrl(url);
        setUploadedFileId(fileId);
        emitUploadedImage({ url, fileId });
      } catch (err) {
        if (!mountedRef.current) return;
        setUploadedUrl(null);
        setUploadedFileId(null);
        emitUploadedImage(null);
        setError(getUploadErrorMessage(err));
        setCanRetry(true); // keep the selected file so the user can retry
      } finally {
        if (mountedRef.current) {
          setUploading(false);
          onUploadingChange?.(false);
        }
      }
    },
    [type, emitUploadedImage, onUploadingChange]
  );

  const handleFile = useCallback(
    (file: File) => {
      // Client-side validation BEFORE uploading. Original file size is checked.
      const validationError = validateImageFile(file);
      if (validationError) {
        setError(validationError);
        setCanRetry(false);
        return;
      }

      revokeObjectUrl();
      const objectUrl = URL.createObjectURL(file);
      objectUrlRef.current = objectUrl;
      setLocalPreviewUrl(objectUrl);
      setSelectedFile(file);
      setUploadedUrl(null);
      setUploadedFileId(null);
      emitUploadedImage(null); // clear any previous uploaded image; new upload pending
      setError(null);
      setCanRetry(false);
      void startUpload(file);
    },
    [revokeObjectUrl, startUpload, emitUploadedImage]
  );

  const retryUpload = useCallback(() => {
    if (selectedFile && !uploading) void startUpload(selectedFile);
  }, [selectedFile, uploading, startUpload]);

  const clearSelection = useCallback(() => {
    revokeObjectUrl();
    setLocalPreviewUrl(null);
    setSelectedFile(null);
    setUploadedUrl(null);
    setUploadedFileId(null);
    setInitialCleared(true);
    emitUploadedImage(null);
    setError(null);
    setCanRetry(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [revokeObjectUrl, emitUploadedImage]);

  const openFilePicker = useCallback(() => {
    if (disabled || uploading) return;
    fileInputRef.current?.click();
  }, [disabled, uploading]);

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = ''; // allow re-selecting the same file
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (disabled || uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !uploading) setIsDragOver(true);
  };

  const onDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const onDropzoneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openFilePicker();
    }
  };

  const effectiveInitialPreview = !initialCleared && !uploadedUrl && !localPreviewUrl ? (initialPreviewUrl || null) : null;
  const previewSrc = uploadedUrl || localPreviewUrl || effectiveInitialPreview;
  const isDisabled = disabled || uploading;
  const hasUploadedImage = Boolean(uploadedUrl && uploadedFileId);
  const hasAnyPreview = Boolean(previewSrc);

  return (
    <div className="image-upload-field full-field">
      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_UPLOAD_ACCEPT_ATTRIBUTE}
        hidden
        aria-hidden="true"
        tabIndex={-1}
        disabled={isDisabled}
        onChange={onInputChange}
      />

      <div
        className={`image-upload-dropzone${isDragOver ? ' dragover' : ''}${previewSrc ? ' has-preview' : ''}`}
        role="button"
        tabIndex={isDisabled ? -1 : 0}
        aria-label={`Upload ${type} image. Drag and drop or press Enter to browse.`}
        aria-disabled={isDisabled}
        onClick={openFilePicker}
        onKeyDown={onDropzoneKeyDown}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {previewSrc ? (
          <div className="image-upload-preview-wrap">
            <img className="image-upload-preview" src={previewSrc} alt={`${type} image preview`} />
            {uploading && (
              <div className="image-upload-overlay" aria-hidden="true">
                <Loader2 size={22} className="image-upload-spinner" />
              </div>
            )}
          </div>
        ) : (
          <div className="image-upload-placeholder">
            <Upload size={22} aria-hidden="true" />
            <span className="image-upload-placeholder-title">Drag &amp; drop an image here</span>
            <span className="image-upload-placeholder-sub">or use the Browse button</span>
          </div>
        )}

        <button
          type="button"
          className="secondary-button compact image-upload-browse"
          disabled={isDisabled}
          onClick={(e) => {
            e.stopPropagation();
            openFilePicker();
          }}
        >
          Browse
        </button>
      </div>

      {/* Selected file + upload status */}
      {(selectedFile || hasAnyPreview) && (
        <div className="image-upload-meta" aria-live="polite">
          <span className="image-upload-filename" title={selectedFile?.name || previewSrc || ''}>
            {selectedFile ? `${selectedFile.name} · ${formatFileSize(selectedFile.size)}` : (hasUploadedImage ? 'Uploaded image' : 'Current image')}
          </span>
          {uploading && (
            <span className="image-upload-status">
              <Loader2 size={13} className="image-upload-spinner" aria-hidden="true" /> Uploading…
            </span>
          )}
          {!uploading && hasUploadedImage && (
            <span className="image-upload-status image-upload-status-success">
              <CheckCircle size={13} aria-hidden="true" /> Uploaded
            </span>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label="Remove selected image"
            disabled={isDisabled}
            onClick={clearSelection}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Uploaded hosted URL (what will be saved) */}
      {uploadedUrl && !uploading && (
        <div className="image-upload-url" title={uploadedUrl}>
          {uploadedUrl}
        </div>
      )}

      {/* Upload error + retry */}
      {error && (
        <div className="form-error image-upload-error" role="alert">
          <span>{error}</span>
          {canRetry && selectedFile && (
            <button type="button" className="secondary-button compact" disabled={uploading} onClick={retryUpload}>
              Retry upload
            </button>
          )}
        </div>
      )}

      <p className="image-upload-hint">{helperText}</p>
    </div>
  );
}

export default ImageUploadField;
