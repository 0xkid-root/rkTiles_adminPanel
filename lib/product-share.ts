/**
 * Admin Product Share helpers.
 *
 * The public product detail route in the RK Tiles storefront is `/products/[slug]`
 * (`app/products/[slug]`, slug-based; `GET /products/slug/:slug`). The shared
 * link is ABSOLUTE and uses the PUBLIC STOREFRONT base URL, never this admin
 * panel's origin, never a dealer/admin-authenticated URL, never the backend API.
 *
 * Public base URL resolution (first non-empty wins, trailing slashes stripped):
 *   1. `NEXT_PUBLIC_STOREFRONT_URL`
 *   2. `NEXT_PUBLIC_SITE_URL`
 * NOT `NEXT_PUBLIC_API_URL` (backend), NOT `window.location.origin` (admin).
 * Production MUST set `NEXT_PUBLIC_STOREFRONT_URL` to the public storefront domain.
 */

/** Minimal product shape needed to build a share link. */
export interface ShareableProduct {
  name?: string;
  slug?: string;
  image?: string;
  published?: boolean;
  active?: boolean;
}

/** Public storefront base URL (no trailing slash); `''` if not configured. */
export function getPublicSiteBaseUrl(): string {
  const configured = (
    process.env.NEXT_PUBLIC_STOREFRONT_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    ''
  ).trim().replace(/\/+$/, '');
  return configured;
}

/** The storefront route segment for products (verified in storefront `app/products/[slug]`). */
export const PUBLIC_PRODUCT_ROUTE_PREFIX = '/products';

/**
 * Absolute public product URL: `<storefrontBase>/products/<encodeURIComponent(slug)>`.
 * Returns `''` when there is no slug. Never returns an admin/dealer/backend URL.
 * If no storefront base is configured, returns the public `/products/<slug>` path
 * (still not admin); production should configure `NEXT_PUBLIC_STOREFRONT_URL`.
 */
export function getPublicProductUrl(product: Pick<ShareableProduct, 'slug'>, baseUrl = getPublicSiteBaseUrl()): string {
  const slug = (product.slug ?? '').trim();
  if (!slug) return '';
  const base = (baseUrl ?? '').trim().replace(/\/+$/, '');
  const path = `${PUBLIC_PRODUCT_ROUTE_PREFIX}/${encodeURIComponent(slug)}`;
  return base ? `${base}${path}` : path;
}

/** Product name for sharing. */
export function getShareTitle(product: Pick<ShareableProduct, 'name'>): string {
  return (product.name ?? '').trim() || 'RK Tiles product';
}

/**
 * Shareable only when the product is PUBLISHED (visible) on the public storefront
 * and a public URL can be built. Unpublished/hidden (`!published`) products are
 * not publicly reachable (`GET /products/slug/:slug` would 404), so sharing is
 * disabled with a clear explanation.
 */
export function isProductShareable(product: ShareableProduct): boolean {
  if (!product.published) return false; // unpublished / hidden -> not on public storefront
  return Boolean(getPublicProductUrl(product));
}

/** Reason sharing is disabled (for `title` / `aria-label`). */
export function shareDisabledReason(product: ShareableProduct): string {
  if (!product.published) return 'Sharing is disabled because this product is not published on the public storefront.';
  if (!getPublicProductUrl(product)) return 'Sharing is disabled because no public product URL can be generated.';
  return '';
}

/** Message used for WhatsApp + native share: product name + public URL. */
export function buildShareMessage(product: ShareableProduct, baseUrl = getPublicSiteBaseUrl()): string {
  const title = getShareTitle(product);
  const url = getPublicProductUrl(product, baseUrl);
  return url ? `${title}\n${url}` : title;
}

/** Official WhatsApp share URL. https://wa.me/?text=ENCODED  (name + public URL). */
export function buildWhatsAppHref(product: ShareableProduct, baseUrl = getPublicSiteBaseUrl()): string {
  return `https://wa.me/?text=${encodeURIComponent(buildShareMessage(product, baseUrl))}`;
}

/** `navigator.share` payload. */
export function buildNativeSharePayload(product: ShareableProduct, baseUrl = getPublicSiteBaseUrl()): { title: string; text: string; url: string } {
  return { title: getShareTitle(product), text: getShareTitle(product), url: getPublicProductUrl(product, baseUrl) };
}

/**
 * Copy `text` to clipboard.
 * 1. async Clipboard API (`navigator.clipboard.writeText`; secure context + permission)
 * 2. legacy `document.execCommand('copy')` fallback (denied permission / insecure context)
 * Returns `true` on success; `false` if every method fails (caller shows a graceful message).
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* fall through to legacy */
    }
  }

  // Legacy fallback.
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '0';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) return true;
    } catch {
      /* ignore */
    }
  }

  return false;
}
