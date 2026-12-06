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

export interface ImageUploadFieldProps {
  /** Backend upload context: `category` or `product`. */
  type: ImageUploadType;
  /** Disable interaction (e.g. while the form is saving). */
  disabled?: boolean;
  /** Called with the hosted URL (`data.url`) after a successful upload, or `null` when cleared/failed. */
  onUploadedUrlChange: (url: string | null) => void;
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
  onUploadedUrlChange,
  onUploadingChange,
  helperText = DEFAULT_HELPER,
}: ImageUploadFieldProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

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

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const startUpload = useCallback(
    async (file: File) => {
      if (!mountedRef.current) return;
      setUploading(true);
      onUploadingChange?.(true);
      setError(null);
      setCanRetry(false);

      try {
        const res = await imageUploadService.uploadImage(file, type);
        const url = res?.data?.url;
        if (!url) {
          throw new Error('Upload succeeded but no image URL was returned. Please try again.');
        }
        if (!mountedRef.current) return;
        setUploadedUrl(url);
        onUploadedUrlChange(url);
      } catch (err) {
        if (!mountedRef.current) return;
        setUploadedUrl(null);
        onUploadedUrlChange(null);
        setError(getUploadErrorMessage(err));
        setCanRetry(true); // keep the selected file so the user can retry
      } finally {
        if (mountedRef.current) {
          setUploading(false);
          onUploadingChange?.(false);
        }
      }
    },
    [type, onUploadedUrlChange, onUploadingChange]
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
      onUploadedUrlChange(null); // clear any previous uploaded URL; new upload pending
      setError(null);
      setCanRetry(false);
      void startUpload(file);
    },
    [revokeObjectUrl, startUpload, onUploadedUrlChange]
  );

  const retryUpload = useCallback(() => {
    if (selectedFile && !uploading) void startUpload(selectedFile);
  }, [selectedFile, uploading, startUpload]);

  const clearSelection = useCallback(() => {
    revokeObjectUrl();
    setLocalPreviewUrl(null);
    setSelectedFile(null);
    setUploadedUrl(null);
    onUploadedUrlChange(null);
    setError(null);
    setCanRetry(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [revokeObjectUrl, onUploadedUrlChange]);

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

  const previewSrc = uploadedUrl || localPreviewUrl;
  const isDisabled = disabled || uploading;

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
      {selectedFile && (
        <div className="image-upload-meta" aria-live="polite">
          <span className="image-upload-filename" title={selectedFile.name}>
            {selectedFile.name} · {formatFileSize(selectedFile.size)}
          </span>
          {uploading && (
            <span className="image-upload-status">
              <Loader2 size={13} className="image-upload-spinner" aria-hidden="true" /> Uploading…
            </span>
          )}
          {!uploading && uploadedUrl && (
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
