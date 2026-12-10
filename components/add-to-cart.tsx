'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Money, ProductVariant } from '@/lib/shopify';
import RingSizeGuide from '@/components/ring-size-guide';
import PdpTrustStrip from '@/components/pdp-trust-strip';
import PdpRingSizeSelect from '@/components/pdp-ring-size-select';
import ProductRingSizeSelect from '@/components/product-ring-size-select';
import { isProductRingSizeAllowed, readProductRingSizeChart } from '@/lib/product-ring-size-chart';
import { isRingSizeOption } from '@/lib/ring-size-chart';
import { trackAddToCart, trackViewItem } from '@/lib/ga-events';
import { trackMetaAddToCart } from '@/lib/meta-events';
import { useAnalyticsPermission } from '@/lib/tracking-privacy';
import { useCart } from './cart-provider';
import SalePriceDisplay from '@/components/sale-price-display';

function formatPrice(amount: string, currencyCode: string) {
  return new Intl.NumberFormat('en-NZ', {
    style: 'currency',
    currencyDisplay: 'code',
    currency: currencyCode,
  }).format(parseFloat(amount));
}

interface Option {
  name: string;
  values: string[];
}

function buildOptions(variants: ProductVariant[]): Option[] {
  const map = new Map<string, Set<string>>();
  for (const v of variants) {
    for (const opt of v.selectedOptions) {
      if (!map.has(opt.name)) map.set(opt.name, new Set());
      map.get(opt.name)!.add(opt.value);
    }
  }
  return Array.from(map.entries()).map(([name, vals]) => ({
    name,
    values: Array.from(vals),
  }));
}

function findVariant(
  variants: ProductVariant[],
  selected: Record<string, string>
): ProductVariant | null {
  return (
    variants.find((v) =>
      v.selectedOptions.every((opt) => selected[opt.name] === opt.value)
    ) ?? null
  );
}

function findMatchingVariants(
  variants: ProductVariant[],
  selected: Record<string, string>
): ProductVariant[] {
  return variants.filter((v) =>
    v.selectedOptions.every((opt) => {
      const selectedValue = selected[opt.name];
      return !selectedValue || selectedValue === opt.value;
    })
  );
}

function priceRangeFromVariants(variants: ProductVariant[]) {
  if (!variants.length) return null;
  const sorted = [...variants].sort(
    (a, b) => parseFloat(a.price.amount) - parseFloat(b.price.amount)
  );
  return {
    min: sorted[0].price,
    max: sorted[sorted.length - 1].price,
  };
}

function sortRingSizeValues(values: string[]): string[] {
  return [...values].sort((a, b) => {
    const na = parseFloat(a);
    const nb = parseFloat(b);
    const aNum = Number.isFinite(na);
    const bNum = Number.isFinite(nb);
    if (aNum && bNum) return na - nb;
    return a.localeCompare(b, 'en-NZ');
  });
}

function isMaterialOption(name: string, values: string[]): boolean {
  const optionName = name.toLowerCase();
  return (
    optionName.includes('material') ||
    optionName.includes('metal') ||
    values.some((value) => /sterling|silver|gold/i.test(value))
  );
}

type ButtonState = 'idle' | 'loading' | 'added' | 'error' | 'select-size';

function subscribeToVariantLink(callback: () => void) {
  window.addEventListener('popstate', callback);
  return () => window.removeEventListener('popstate', callback);
}

function linkedVariantId() {
  return new URLSearchParams(window.location.search).get('variant');
}

type AddToCartProps = {
  productId: string;
  variants: ProductVariant[];
  priceRange: { minVariantPrice: Money; maxVariantPrice: Money };
  /** Shown on the mobile sticky bar (truncated in CSS). */
  productTitle: string;
  sizeChartJson?: string | null;
};

export default function AddToCart(props: AddToCartProps) {
  // Keep server/hydration defaults identical, then apply the actual buying link.
  const requestedVariantId = useSyncExternalStore<string | null | undefined>(
    subscribeToVariantLink,
    linkedVariantId,
    () => undefined,
  );
  const analyticsPermission = useAnalyticsPermission();
  const viewedProduct = useRef<string | null>(null);
  useEffect(() => {
    if (requestedVariantId === undefined || analyticsPermission !== 'allowed' ||
        viewedProduct.current === props.productId || !props.variants[0]) return;
    const viewedVariant = requestedVariantId && /^\d+$/.test(requestedVariantId)
      ? props.variants.find((v) => v.id.split('/').pop() === requestedVariantId)
      : undefined;
    trackViewItem({
      productId: props.productId,
      productTitle: props.productTitle,
      variant: viewedVariant ?? props.variants[0],
      quantity: 1,
    });
    viewedProduct.current = props.productId;
  }, [analyticsPermission, requestedVariantId, props.productId, props.productTitle, props.variants]);

  return (
    <VariantSelector
      key={`${props.productId}:${requestedVariantId ?? ''}`}
      {...props}
      requestedVariantId={requestedVariantId}
    />
  );
}

function VariantSelector({
  productId,
  variants,
  priceRange,
  productTitle,
  requestedVariantId,
  sizeChartJson,
}: AddToCartProps & { requestedVariantId: string | null | undefined }) {
  const { addToCart } = useCart();
  const options = buildOptions(variants);
  /** Single-variant products still carry Shopify's Title/Default Title option; no picker needed. */
  const showVariantPicker = variants.length > 1;
  const hasRingSizes = options.some((o) => isRingSizeOption(o.name, o.values));
  const hasMaterialOptions = options.some((o) => isMaterialOption(o.name, o.values));
  const showSterlingOnlyMaterial = hasRingSizes && !hasMaterialOptions;
  const sizeChart = readProductRingSizeChart(sizeChartJson);

  const [selected, setSelected] = useState<Record<string, string>>(() => {
    const linkedVariant = requestedVariantId && /^\d+$/.test(requestedVariantId)
      ? variants.find((v) => v.id.split('/').pop() === requestedVariantId)
      : undefined;
    if (linkedVariant) {
      return Object.fromEntries(linkedVariant.selectedOptions.map((opt) => [opt.name, opt.value]));
    }
    const defaults: Record<string, string> = {};
    for (const opt of options) {
      defaults[opt.name] = isRingSizeOption(opt.name, opt.values)
        ? ''
        : opt.values[0];
    }
    return defaults;
  });

  const [btnState, setBtnState] = useState<ButtonState>('idle');
  const chartForMaterial = sizeChart && options.some((option) =>
    isMaterialOption(option.name, option.values)
      && (Array.isArray(sizeChart.material) ? sizeChart.material : [sizeChart.material]).includes(selected[option.name])
  ) ? sizeChart : null;
  const RingSizeSelect = chartForMaterial ? ProductRingSizeSelect : PdpRingSizeSelect;
  const selectedMaterial = options.find((option) => isMaterialOption(option.name, option.values));
  const chartAllowsSize = (value: string) => !chartForMaterial || isProductRingSizeAllowed(
    chartForMaterial, value, selectedMaterial ? selected[selectedMaterial.name] : ''
  );
  const [showStickyCart, setShowStickyCart] = useState(false);
  const mainAddButtonRef = useRef<HTMLButtonElement>(null);

  const needsRingSize = options.some(
    (o) => isRingSizeOption(o.name, o.values) && (!selected[o.name]
      || !chartAllowsSize(selected[o.name]))
  );

  const variant = findVariant(variants, selected);
  const available = variant?.availableForSale ?? false;
  const matchingVariants = findMatchingVariants(variants, selected);
  const selectedPriceRange = priceRangeFromVariants(matchingVariants);

  const minP = priceRange.minVariantPrice;
  const maxP = priceRange.maxVariantPrice;
  const displayMinPrice = selectedPriceRange?.min ?? minP;
  const displayMaxPrice = selectedPriceRange?.max ?? maxP;
  const hasPriceRange = parseFloat(displayMaxPrice.amount) > parseFloat(displayMinPrice.amount);
  const priceLabel = variant
    ? formatPrice(variant.price.amount, variant.price.currencyCode)
    : hasPriceRange
      ? `From ${formatPrice(displayMinPrice.amount, displayMinPrice.currencyCode)}`
      : formatPrice(displayMinPrice.amount, displayMinPrice.currencyCode);

  // Crossed-out "was" price only when Shopify compare-at is higher than the selling price.
  const compareAtForDisplay = (() => {
    const displayedVariant = variant ?? matchingVariants.find(
      (candidate) => parseFloat(candidate.price.amount) === parseFloat(displayMinPrice.amount)
    );
    if (!displayedVariant?.compareAtPrice) return null;
    const selling = parseFloat(displayedVariant.price.amount);
    const was = parseFloat(displayedVariant.compareAtPrice.amount);
    return was > selling ? displayedVariant.compareAtPrice : null;
  })();

  useEffect(() => {
    const updateStickyCart = () => {
      const button = mainAddButtonRef.current;
      if (!button) {
        setShowStickyCart(false);
        return;
      }
      setShowStickyCart(button.getBoundingClientRect().bottom < 0);
    };

    updateStickyCart();
    window.addEventListener('scroll', updateStickyCart, { passive: true });
    window.addEventListener('resize', updateStickyCart);
    return () => {
      window.removeEventListener('scroll', updateStickyCart);
      window.removeEventListener('resize', updateStickyCart);
    };
  }, []);

  const handleAdd = async () => {
    if (needsRingSize) {
      setBtnState('select-size');
      setTimeout(() => setBtnState('idle'), 2500);
      return;
    }
    if (!variant || !available) return;
    setBtnState('loading');
    try {
      const quantity = 1;
      await addToCart(variant.id, quantity);
      trackMetaAddToCart({ productTitle, variant, quantity });
      try {
        trackAddToCart({ productId, productTitle, variant, quantity });
      } catch { /* A blocked analytics tag must not make a successful cart addition look failed. */ }
      setBtnState('added');
      setTimeout(() => setBtnState('idle'), 2000);
    } catch {
      setBtnState('error');
      setTimeout(() => setBtnState('idle'), 2500);
    }
  };

  const soldOut = !needsRingSize && Boolean(variant) && !available;
  const addDisabled =
    soldOut || btnState === 'loading' || btnState === 'added';

  function addButtonLabel(short = false): string {
    if (needsRingSize && btnState === 'select-size') {
      return 'Please select size';
    }
    if (soldOut) return short ? 'Sold out' : 'Sold Out';
    if (btnState === 'loading') return 'Adding…';
    if (btnState === 'added') return short ? 'Added' : 'Added to Cart';
    if (btnState === 'error') return short ? 'Error' : 'Something went wrong';
    return short ? 'Add to cart' : 'Add to Cart';
  }

  function addButtonClassName(compact = false): string {
    const base = compact
      ? 'shrink-0 px-5 py-3 text-[11px] tracking-[0.18em] uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/50 focus-visible:ring-offset-2 focus-visible:ring-offset-cream'
      : 'w-full py-4 text-xs tracking-[0.2em] uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/50 focus-visible:ring-offset-2 focus-visible:ring-offset-cream';

    if (soldOut) {
      return `${base} bg-charcoal/10 text-charcoal/30 cursor-not-allowed`;
    }
    if (btnState === 'added') {
      return `${base} bg-charcoal text-cream`;
    }
    if (btnState === 'error') {
      return `${base} bg-red-800 text-cream`;
    }
    if (btnState === 'select-size') {
      return `${base} bg-burgundy text-cream`;
    }
    return `${base} bg-burgundy text-cream hover:bg-accent-hover`;
  }

  return (
    <>
      <SalePriceDisplay priceLabel={priceLabel} compareAt={compareAtForDisplay} size="lg" />
      <div className="mt-4">
        <PdpTrustStrip />
      </div>
      <div className="mt-6 h-px bg-charcoal/8" />
      <div className="space-y-6">
        {showSterlingOnlyMaterial ? (
          <div>
            <p className="mb-3 text-xs uppercase tracking-widest text-charcoal/65">
              Jewellery material
            </p>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex min-h-11 items-center border border-burgundy bg-burgundy px-4 py-2 text-xs tracking-wide text-cream">
                Sterling silver
              </span>
            </div>
          </div>
        ) : null}

        {/* Variant options (hidden for single-variant products) */}
        {showVariantPicker &&
          options.map((opt) => {
            const ringSize = isRingSizeOption(opt.name, opt.values);
            const materialOption = isMaterialOption(opt.name, opt.values);
            const valuesForUi = ringSize
              ? sortRingSizeValues(chartForMaterial ? Object.keys(chartForMaterial.sizes) : sizeChart
                ? opt.values.filter((value) => findMatchingVariants(variants, { ...selected, [opt.name]: value }).length > 0)
                : opt.values)
              : opt.values;

            if (ringSize) {
              const fieldId = `pdp-ring-size-${opt.name.replace(/\s+/g, '-').toLowerCase()}`;
              const labelId = `${fieldId}-label`;
              return (
                <div key={opt.name}>
                  <label
                    id={labelId}
                    htmlFor={fieldId}
                    className="mb-3 block text-xs uppercase tracking-widest text-charcoal/65"
                  >
                    Ring size
                  </label>
                  <RingSizeSelect
                    id={fieldId}
                    labelId={labelId}
                    values={valuesForUi}
                    selectedValue={chartAllowsSize(selected[opt.name]) ? selected[opt.name] : ''}
                    diametreForValue={chartForMaterial ? (value) => chartForMaterial.sizes[value]?.diametreMm : undefined}
                    approxNzForValue={chartForMaterial ? (value) => chartForMaterial.sizes[value]?.approxNz : undefined}
                    estimatedDiametreForValue={chartForMaterial ? (value) => chartForMaterial.sizes[value]?.estimatedDiametre ?? false : undefined}
                    showRequired={btnState === 'select-size'}
                    onChange={(val) => {
                      setSelected((s) => ({ ...s, [opt.name]: val }));
                      if (btnState === 'select-size') setBtnState('idle');
                    }}
                    availabilityForValue={(val) => {
                      if (!chartAllowsSize(val)) return false;
                      const testVariant = findVariant(variants, {
                        ...selected,
                        [opt.name]: val,
                      });
                      return testVariant?.availableForSale ?? false;
                    }}
                  />
                  <div className="mt-3">
                    <RingSizeGuide />
                  </div>
                </div>
              );
            }

            return (
              <div key={opt.name}>
                <p className="mb-3 text-xs uppercase tracking-widest text-charcoal/65">
                  {materialOption ? 'Jewellery material' : opt.name}
                </p>
                <div className="flex flex-wrap gap-2">
                  {valuesForUi.map((val) => {
                    const isSelected = selected[opt.name] === val;
                    const selectionForMaterial = sizeChart && materialOption
                      ? Object.fromEntries(Object.entries(selected).filter(([name]) =>
                        !options.some((option) => option.name === name && isRingSizeOption(option.name, option.values))))
                      : selected;
                    const testVariants = findMatchingVariants(variants, {
                      ...selectionForMaterial,
                      [opt.name]: val,
                    });
                    const isAvailable = testVariants.some((v) => v.availableForSale);
                    return (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setSelected((s) => {
                          const next = { ...s, [opt.name]: val };
                          if (sizeChart && materialOption) {
                            for (const option of options) {
                              if (isRingSizeOption(option.name, option.values)) next[option.name] = '';
                            }
                          }
                          return next;
                        })}
                        disabled={!isAvailable}
                        className={`min-h-11 border px-4 py-2 text-xs tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/40 focus-visible:ring-offset-2 focus-visible:ring-offset-cream ${
                          isSelected
                            ? 'border-burgundy bg-burgundy text-cream'
                            : isAvailable
                              ? 'border-charcoal/20 text-charcoal hover:border-charcoal/50'
                              : 'cursor-not-allowed border-charcoal/10 text-charcoal/25 line-through'
                        }`}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
                {hasRingSizes && materialOption && /gold/i.test(selected[opt.name] ?? '') ? (
                  <div className="mt-4 border-l-2 border-burgundy/30 pl-4">
                    <p className="font-serif text-base text-charcoal">
                      Free resizing with solid gold
                    </p>
                    <p className="mt-2 text-sm font-light leading-relaxed text-charcoal/65">
                      Your solid gold ring includes one free resize. Unsure of your size?
                      Book an appointment to have your finger measured.
                    </p>
                    <a
                      href="/pages/appointment-online"
                      className="mt-3 inline-block text-xs font-medium text-burgundy underline underline-offset-4 hover:text-burgundy/70"
                    >
                      Book a sizing appointment
                    </a>
                  </div>
                ) : null}
              </div>
            );
          })}

        {hasRingSizes && !showVariantPicker && (
          <div>
            <RingSizeGuide />
          </div>
        )}

        {hasRingSizes ? (
          <p className="text-left text-xs font-medium tracking-wide text-charcoal/65">
            14K &amp; 18K Gold available on request
          </p>
        ) : null}

        {/* Add to cart button */}
        <button
          ref={mainAddButtonRef}
          type="button"
          onClick={handleAdd}
          disabled={addDisabled}
          className={addButtonClassName()}
        >
          {addButtonLabel()}
        </button>
      </div>

      {/* Cold-traffic style sticky bar: mirrors main CTA on small viewports */}
      <div
        aria-hidden={!showStickyCart}
        className={`fixed inset-x-0 bottom-0 z-40 border-t border-charcoal/10 bg-cream/95 px-4 py-3 backdrop-blur-md transition-all duration-300 md:hidden ${
          showStickyCart
            ? 'visible translate-y-0 opacity-100'
            : 'invisible pointer-events-none translate-y-full opacity-0'
        }`}
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-widest text-charcoal/65 truncate">
              {productTitle}
            </p>
            <SalePriceDisplay
              priceLabel={priceLabel}
              compareAt={compareAtForDisplay}
              size="sm"
            />
          </div>
          <button
            type="button"
            onClick={handleAdd}
            disabled={addDisabled}
            className={addButtonClassName(true)}
          >
            {addButtonLabel(true)}
          </button>
        </div>
      </div>
    </>
  );
}
