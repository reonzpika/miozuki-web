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
