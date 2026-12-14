import Link from 'next/link';
import type { Collection } from '@/lib/shopify';
import { richTextToPlain, clipAfterNeedAssistanceQuestion } from '@/components/rich-text';

type Props = {
  collection: Collection;
};

export default function CollectionHeroBanner({ collection }: Props) {
  // Keep the collection's existing curated intro; the long description stays below.
  const blurbRaw =
    collection.metafield?.value != null ? richTextToPlain(collection.metafield.value) : '';
  const blurb = blurbRaw.trim() ? clipAfterNeedAssistanceQuestion(blurbRaw.trim()) : '';

  return (
    <section className="bg-cream px-6 py-8 text-center md:px-10 md:py-10">
      <div className="mx-auto max-w-4xl">
        <nav aria-label="Breadcrumb" className="mb-4 hidden justify-center md:flex">
          <ol className="flex flex-wrap items-center justify-center gap-x-2 text-[11px] uppercase tracking-[0.12em] text-charcoal/60">
            <li>
              <Link href="/" className="transition-colors hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/40">
                Home
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link href="/collections" className="transition-colors hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/40">
                Collections
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-charcoal/80">{collection.title}</li>
          </ol>
        </nav>
        <h1 className="font-serif text-3xl leading-tight text-charcoal md:text-5xl">
          {collection.title}
        </h1>
        {blurb ? (
          <p className="mx-auto mt-4 max-w-3xl text-sm leading-relaxed text-charcoal/70 md:text-base">
            {blurb}
          </p>
        ) : null}
      </div>
    </section>
  );
}
