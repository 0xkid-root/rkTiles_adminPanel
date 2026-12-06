'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, MessageCircle, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Product } from '@/lib/admin/store';
import { productImage } from '@/lib/admin/store';
import { Modal } from '@/components/admin/admin-extras';
import {
  buildNativeSharePayload,
  buildWhatsAppHref,
  copyToClipboard,
  getPublicProductUrl,
  isProductShareable,
  shareDisabledReason,
} from '@/lib/product-share';

/**
 * Admin Product Share action (product row).
 *
 * Opens a small, clean share modal with:
 *  - product name + image thumbnail
 *  - absolute PUBLIC storefront URL (`<NEXT_PUBLIC_STOREFRONT_URL>/products/<slug>`;
 *    never admin-only / dealer-authenticated; never the backend API)
 *  - Copy Link (Clipboard API + legacy fallback; success toast
 *    `Product link copied successfully`; closes after copying)
 *  - WhatsApp (`https://wa.me/?text=...`, name + public URL, new tab/window)
 *  - Native Share (`navigator.share`, when supported; Copy Link is the fallback)
 *
 * Rendered in a portal above the scrollable table (no clipping).
 * Published products: shareable. Unpublished/hidden (not `published`): disabled
 * with a clear explanation. Does NOT change Edit/Delete; stops row-click
 * propagation; no product CRUD / backend calls.
 */
export function ProductShareButton({ product }: { product: Product }) {
  const [open, setOpen] = useState(false);
  const [nativeShareAvailable, setNativeShareAvailable] = useState(false);
  const [copied, setCopied] = useState(false);
  const [mounted, setMounted] = useState(false);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const urlRef = useRef<HTMLInputElement | null>(null);

  const shareable = isProductShareable(product);
  const shareUrl = getPublicProductUrl(product);
  const disabledReason = shareDisabledReason(product);
  const thumbnail = product.image?.trim() || productImage(0);
  const whatsAppHref = buildWhatsAppHref(product);

  useEffect(() => setMounted(true), []);

  // Web Share API availability (client only).
  useEffect(() => {
    setNativeShareAvailable(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  const closeModal = useCallback(() => {
    setOpen(false);
    setCopied(false);
    triggerRef.current?.focus();
  }, []);

  const stop = useCallback((e: { preventDefault(): void; stopPropagation(): void }) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  // Close on Escape.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, closeModal]);

  const handleTriggerClick = useCallback(
    (e: React.MouseEvent) => {
      stop(e);
      if (!shareable) return;
      setOpen(true);
      setCopied(false);
    },
    [shareable, stop]
  );

  const handleCopyLink = useCallback(
    async (e: React.MouseEvent) => {
      stop(e);
      if (!shareable || !shareUrl) return;
      const ok = await copyToClipboard(shareUrl);
      if (ok) {
        setCopied(true);
        toast.success('Product link copied successfully');
        closeModal(); // close after copying
      } else {
        setCopied(false);
        toast.error('Could not copy link. Please copy the URL manually.'); // graceful; URL left selectable
        requestAnimationFrame(() => urlRef.current?.select());
      }
    },
    [shareable, shareUrl, stop, closeModal]
  );

  const handleNativeShare = useCallback(
    async (e: React.MouseEvent) => {
      stop(e);
      if (!shareable) return;
      const payload = buildNativeSharePayload(product);
      try {
        if (typeof navigator.canShare === 'function' && !navigator.canShare(payload)) {
          toast.error('Native sharing is unavailable. Use Copy Link or WhatsApp.');
          return;
        }
        await navigator.share(payload);
        closeModal();
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return; // user cancelled
        toast.error('Native sharing failed. Use Copy Link instead.'); // Copy Link fallback
      }
    },
    [product, shareable, stop, closeModal]
  );

  const handleWhatsApp = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation(); // anchor opens new tab; never trigger row selection
      if (!shareable) e.preventDefault();
      closeModal();
    },
    [shareable, closeModal]
  );

  const modal = (
    <Modal title={`Share ${product.name}`} onClose={closeModal}>
      <div className="product-share-modal">
        <div className="product-share-head">
          <span className="product-share-title-row">
            <img className="product-share-thumb" src={thumbnail} alt={product.name} />
            <strong className="product-share-name" title={product.name}>{product.name}</strong>
          </span>
        </div>

        <label className="product-share-url-label">
          Public URL
          <input
            ref={urlRef}
            type="text"
            readOnly
            value={shareUrl}
            className="product-share-url"
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
          />
        </label>

        <div className="product-share-actions">
          <button type="button" className="secondary-button compact" onClick={handleCopyLink}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            <span>Copy Link</span>
          </button>

          <a
            className="secondary-button compact"
            href={whatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Share on WhatsApp"
            onClick={handleWhatsApp}
          >
            <MessageCircle size={14} aria-hidden="true" />
            <span>WhatsApp</span>
          </a>

          {nativeShareAvailable && (
            <button type="button" className="secondary-button compact" onClick={handleNativeShare}>
              <Share2 size={14} aria-hidden="true" />
              <span>Share</span>
            </button>
          )}
        </div>

        {!nativeShareAvailable && (
          <p className="product-share-note">Native sharing isn&apos;t supported here; use Copy Link or WhatsApp.</p>
        )}
      </div>
    </Modal>
  );

  return (
    <span className="product-share" style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-button"
        aria-label={shareable ? `Share ${product.name}` : `Share ${product.name} (disabled)`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-disabled={!shareable}
        disabled={!shareable}
        title={shareable ? `Share ${product.name}` : disabledReason || 'Sharing is disabled.'}
        onClick={handleTriggerClick}
      >
        <Share2 size={15} aria-hidden="true" />
      </button>

      {!shareable && (
        <span className="sr-only" role="note">{disabledReason}</span>
      )}

      {open && shareable && mounted && createPortal(modal, document.body)}
    </span>
  );
}

export default ProductShareButton;
