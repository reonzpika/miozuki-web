'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useCart } from './cart-provider';
import { getCart, removeCartLines } from '@/lib/shopify/cart';
import type { Cart } from '@/lib/shopify/cart';
import SalePriceDisplay from '@/components/sale-price-display';
import { trackBeginCheckout, trackRemoveFromCart, trackViewCart } from '@/lib/ga-events';
import { useAnalyticsPermission } from '@/lib/tracking-privacy';

function formatPrice(amount: string, currencyCode: string) {
  return new Intl.NumberFormat('en-NZ', {
    style: 'currency',
    currencyDisplay: 'code',
    currency: currencyCode,
  }).format(parseFloat(amount));
}

export default function CartDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { cartId, cartCount, checkoutUrl, updateCartCount, setCheckoutUrl, prepareCheckout } = useCart();
  const checkoutPending = useRef(false);
  const analyticsPermission = useAnalyticsPermission();
  const viewedCart = useRef<string | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [acknowledgedTerms, setAcknowledgedTerms] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) { viewedCart.current = null; return; }
    if (!cart || analyticsPermission !== 'allowed' || viewedCart.current === cart.id) return;
    trackViewCart(cart);
    viewedCart.current = cart.id;
  }, [open, cart, analyticsPermission]);

  // Fetch cart when drawer opens
  useEffect(() => {
    if (!open || !cartId) return;
    getCart(cartId).then(setCart).catch(() => {});
  }, [open, cartId, cartCount]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  const handleRemove = async (lineId: string) => {
    if (!cartId) return;
    setRemoving(lineId);
    try {
      const updated = await removeCartLines(cartId, [lineId]);
      const removed = cart?.lines.edges.find(({ node }) => node.id === lineId)?.node;
      if (removed) trackRemoveFromCart(removed);
      setCart(updated);
      updateCartCount(updated.totalQuantity);
      setCheckoutUrl(updated.checkoutUrl);
    } finally {
      setRemoving(null);
    }
  };

  const lines = cart?.lines.edges.map((e) => e.node) ?? [];

  return (
    <>
      {/* Backdrop */}
      <div
        ref={overlayRef}
        onClick={onClose}
        className={`fixed inset-0 bg-charcoal/30 z-40 transition-opacity duration-300 ${
          open ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Drawer */}
      <div
        className={`fixed top-0 right-0 h-full w-full max-w-sm bg-cream z-50 flex flex-col shadow-2xl transition-transform duration-300 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-charcoal/8">
          <h2 className="font-serif text-lg text-charcoal">Your Cart</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-charcoal/65 transition-colors hover:text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/40 focus-visible:ring-offset-2 focus-visible:ring-offset-cream -mr-2"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Lines */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
          {lines.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
              <p className="text-charcoal/65 text-sm">Your cart is empty.</p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 px-4 text-xs tracking-widest uppercase text-burgundy transition-colors hover:text-burgundy/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/40 focus-visible:ring-offset-2 focus-visible:ring-offset-cream rounded-sm"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            lines.map((line) => (
              <div key={line.id} className="flex gap-4">
                {/* Image */}
                <div className="relative w-20 h-20 flex-shrink-0 bg-cream/60 overflow-hidden">
                  {line.merchandise.product.featuredImage ? (
                    <Image
                      src={line.merchandise.product.featuredImage.url}
                      alt={line.merchandise.product.featuredImage.altText ?? line.merchandise.product.title}
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-charcoal/20 text-xs">M</span>
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <Link
                    href={`/products/${line.merchandise.product.handle}`}
                    onClick={onClose}
                    className="text-sm text-charcoal leading-snug hover:text-burgundy transition-colors line-clamp-2"
                  >
                    {line.merchandise.product.title}
                  </Link>
                  {line.merchandise.title !== 'Default Title' && (
                    <p className="text-xs text-charcoal/65 mt-0.5">
                      {line.merchandise.title}
                    </p>
                  )}
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-1 text-sm text-burgundy font-medium">
                      <SalePriceDisplay
                        priceLabel={formatPrice(line.merchandise.price.amount, line.merchandise.price.currencyCode)}
                        compareAt={line.merchandise.compareAtPrice}
                        size="sm"
                      />
                      {line.quantity > 1 && (
                        <span className="text-charcoal/65 text-xs ml-1">×{line.quantity}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(line.id)}
                      disabled={removing === line.id}
                      className="inline-flex min-h-11 min-w-[4.5rem] shrink-0 items-center justify-center px-2 text-xs text-charcoal/65 transition-colors hover:text-charcoal/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/40 focus-visible:ring-offset-2 focus-visible:ring-offset-cream rounded-sm disabled:opacity-50"
                      aria-label="Remove item"
                    >
                      {removing === line.id ? '…' : 'Remove'}
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {lines.length > 0 && cart && (
          <div className="mt-auto border-t border-charcoal/8 bg-cream px-6 pt-6 space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="flex justify-between text-sm">
              <span className="text-charcoal/65">Subtotal</span>
              <span className="text-charcoal font-medium">
                {formatPrice(cart.cost.subtotalAmount.amount, cart.cost.subtotalAmount.currencyCode)}
              </span>
            </div>
            <label className="flex items-start gap-3 text-xs leading-relaxed text-charcoal">
              <input
                type="checkbox"
                checked={acknowledgedTerms}
                onChange={(event) => setAcknowledgedTerms(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-burgundy"
              />
              <span>
                I acknowledge that <strong className="font-medium">made-to-order</strong> items require{' '}
                <strong className="font-medium">3–5 weeks for production</strong> and delivery, and orders{' '}
                <strong className="font-medium">cannot be cancelled, returned or refunded</strong> for change of mind once confirmed.
              </span>
            </label>
            <a
              href={acknowledgedTerms ? (checkoutUrl ?? '#') : undefined}
              role="link"
              aria-disabled={!acknowledgedTerms}
              onClick={async (event) => {
                if (!acknowledgedTerms) {
                  event.preventDefault();
                  return;
                }
                if (!checkoutUrl || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                if (checkoutPending.current) return;
                checkoutPending.current = true;
                setCheckoutError(null);
                try {
                  try { if (cart) trackBeginCheckout(cart); } catch { /* Telemetry cannot block checkout. */ }
                  const destination = await prepareCheckout();
                  if (!destination) throw new Error('Checkout could not be confirmed.');
                  window.location.assign(destination);
                } catch {
                  setCheckoutError('We could not confirm your cart. Please reopen it and try again.');
                } finally {
                  checkoutPending.current = false;
                }
              }}
              className={`block w-full text-center bg-burgundy text-cream py-4 text-xs tracking-[0.2em] uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/50 focus-visible:ring-offset-2 focus-visible:ring-offset-cream ${acknowledgedTerms ? 'hover:bg-accent-hover' : 'opacity-50 cursor-not-allowed'}`}
            >
              Checkout
            </a>
            {checkoutError && <p role="alert" className="text-xs text-burgundy">{checkoutError}</p>}
            <p className="text-xs text-charcoal/65">
              Shipping and taxes calculated at checkout. We ship to NZ and
              Australia; AU orders are charged in AUD at checkout.
            </p>
          </div>
        )}
      </div>
    </>
  );
}
