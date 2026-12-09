import { getProductReviews } from '@/lib/judgeme/client';
import type { JudgeMeReview, RatingSummary } from '@/lib/judgeme/types';
import type { ProductSummary } from '@/lib/shopify';
import { cleanDescriptionHtml } from '@/lib/description-html';
import CollectionReviewCarousel, { type CollectionReviewCard } from './collection-review-carousel';
import './ring-collection-content.css';

type Selection = { handle: string; excerpt: string };
const REVIEW_SLOT = /<div\b[^>]*\bid="ring-collection-reviews"[^>]*>\s*<\/div>/i;

export function hasRingCollectionContent(html: string | null | undefined): boolean {
  return Boolean(html?.includes('data-ring-collection-content=') && REVIEW_SLOT.test(html));
}

function reviewSelections(slot: string): Selection[] {
  const encoded = slot.match(/\bdata-selection="([A-Za-z0-9_-]+)"/)?.[1];
  if (!encoded || encoded.length > 20000) return [];
  try {
    const parsed: unknown = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is Selection =>
      typeof item?.handle === 'string' && typeof item?.excerpt === 'string' && item.excerpt.length <= 1000,
    ).slice(0, 50);
  } catch { return []; }
}

export default async function RingCollectionContent({ html, products, ratings }: {
  html: string;
  products: ProductSummary[];
  ratings: Record<string, RatingSummary>;
}) {
  const slot = html.match(REVIEW_SLOT);
  if (!slot || slot.index == null) return null;
  const selections = reviewSelections(slot[0]);
  const selectedHandles = new Set(selections.map(selection => selection.handle));
  const reviewedProducts = products.filter(product =>
    selectedHandles.has(product.handle) || (ratings[product.id.split('/').pop() ?? '']?.count ?? 0) > 0,
  );
  const sourceReviews = (await Promise.all(reviewedProducts.map(async product => {
    const data = await getProductReviews(product.id);
    return data.reviews.map(review => ({ product, review }));
  }))).flat();
  const cards: CollectionReviewCard[] = [];
  const used = new Set<number>();
  const normalise = (text: string) => text.replace(/\s+/g, ' ').trim();

  function add(product: ProductSummary, review: JudgeMeReview, quote: string) {
    if (used.has(review.id) || !quote || review.rating < 1 || review.rating > 5) return;
    used.add(review.id);
    cards.push({
      id: review.id, quote, rating: review.rating,
      name: review.reviewer.name,
      date: new Intl.DateTimeFormat('en-NZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Pacific/Auckland' }).format(new Date(review.created_at)),
      productTitle: product.title,
      productHref: `/products/${product.handle}#reviews`,
      image: product.featuredImage ? { url: product.featuredImage.url, alt: product.featuredImage.altText || product.title } : null,
    });
  }

  // Shopify stores editorial display selections. Quotes are taken only from
  // matching, currently public Judge.me bodies; stored copy is never a fallback.
  for (const selection of selections) {
    const excerpt = normalise(selection.excerpt);
    const source = sourceReviews.find(({ product, review }) =>
      product.handle === selection.handle && !used.has(review.id) && normalise(review.body || '').includes(excerpt),
    );
    if (source) {
      const body = normalise(source.review.body);
      add(source.product, source.review, body.slice(body.indexOf(excerpt), body.indexOf(excerpt) + excerpt.length));
    }
  }
  // New public ring reviews join the rotation without a website code edit.
  for (const { product, review } of sourceReviews) {
    const body = normalise(review.body || '');
    const excerpt = body.length <= 180 ? body : `${body.slice(0, 180).replace(/\s+\S*$/, '')}…`;
    add(product, review, excerpt);
  }

  return (
    <div className="ring-collection-content" id="ring-collection-content">
      <div className="ring-html-fragment" dangerouslySetInnerHTML={{ __html: cleanDescriptionHtml(html.slice(0, slot.index), undefined, { eagerFirstImage: false }) }} />
      <CollectionReviewCarousel reviews={cards} />
      <div className="ring-html-fragment" dangerouslySetInnerHTML={{ __html: cleanDescriptionHtml(html.slice(slot.index + slot[0].length), undefined, { eagerFirstImage: false }) }} />
    </div>
  );
}
