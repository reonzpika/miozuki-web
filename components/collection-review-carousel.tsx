'use client';

import { useEffect, useRef } from 'react';

export interface CollectionReviewCard {
  id: number;
  quote: string;
  rating: number;
  name: string;
  date: string;
  productTitle: string;
  productHref: string;
  image: { url: string; alt: string } | null;
}

export default function CollectionReviewCarousel({ reviews }: { reviews: CollectionReviewCard[] }) {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const track = section.querySelector<HTMLElement>('.review-carousel-track')!;
    const cards = Array.from(track.querySelectorAll<HTMLElement>('.review'));
    const previous = section.querySelector<HTMLButtonElement>('#review-prev')!;
    const next = section.querySelector<HTMLButtonElement>('#review-next')!;
    const toggle = section.querySelector<HTMLButtonElement>('#review-toggle')!;
    const status = section.querySelector<HTMLElement>('#review-status')!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let paused = motion.matches;
    let hovered = false;
    let focused = false;
    let inView = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function layout() {
      const gap = parseFloat(getComputedStyle(track).columnGap) || 24;
      const step = cards[0].getBoundingClientRect().width + gap;
      const visible = Math.max(1, Math.round((track.clientWidth + gap) / step));
      const maxStart = Math.max(0, cards.length - visible);
      const start = Math.max(0, Math.min(maxStart, Math.round(track.scrollLeft / step)));
      return { step, visible, maxStart, start };
    }

    function update() {
      const { visible, start } = layout();
      const end = Math.min(cards.length, start + visible);
      status.textContent = `${start + 1}${end > start + 1 ? `–${end}` : ''} of ${cards.length}`;
      previous.disabled = next.disabled = cards.length <= visible;
    }

    function sync() {
      clearTimeout(timer);
      const rotating = !paused && !hovered && !focused && inView && !document.hidden && cards.length > 1;
      toggle.textContent = paused ? 'Play' : 'Pause';
      toggle.setAttribute('aria-label', paused ? 'Play review rotation' : 'Pause review rotation');
      status.setAttribute('aria-live', rotating ? 'off' : 'polite');
      section!.dataset.rotation = rotating ? 'playing' : 'paused';
      if (rotating) timer = setTimeout(() => { move(1, true); sync(); }, 4000);
    }

    function move(direction: number, automatic = false) {
      const { step, visible, maxStart, start } = layout();
      const amount = automatic ? 1 : visible;
      const target = direction > 0
        ? (start >= maxStart ? 0 : Math.min(maxStart, start + amount))
        : (start <= 0 ? maxStart : Math.max(0, start - amount));
      if (!automatic) { paused = true; sync(); }
      track.scrollTo({ left: target * step, behavior: motion.matches ? 'auto' : 'smooth' });
    }

    const controller = new AbortController();
    const options = { signal: controller.signal };
    previous.addEventListener('click', () => move(-1), options);
    next.addEventListener('click', () => move(1), options);
    toggle.addEventListener('click', () => {
      paused = !paused;
      if (!paused) hovered = false;
      focused = section.contains(document.activeElement) && document.activeElement !== toggle;
      sync();
    }, options);
    track.addEventListener('scroll', update, { ...options, passive: true });
    track.addEventListener('pointerdown', () => { paused = true; sync(); }, options);
    track.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault(); move(event.key === 'ArrowRight' ? 1 : -1);
      }
    }, options);
    section.addEventListener('mouseenter', () => { hovered = true; sync(); }, options);
    section.addEventListener('mouseleave', () => { hovered = false; sync(); }, options);
    section.addEventListener('focusin', event => { focused = event.target !== toggle; sync(); }, options);
    section.addEventListener('focusout', event => {
      focused = event.relatedTarget instanceof Node && section.contains(event.relatedTarget) && event.relatedTarget !== toggle;
      sync();
    }, options);
    document.addEventListener('visibilitychange', sync, options);
    motion.addEventListener('change', () => { if (motion.matches) paused = true; sync(); }, options);
    const observer = new IntersectionObserver(entries => { inView = entries[0].isIntersecting; sync(); }, { threshold: 0.25 });
    observer.observe(section);
    const resize = new ResizeObserver(() => { update(); sync(); });
    resize.observe(track);
    update(); sync();
    return () => { clearTimeout(timer); controller.abort(); observer.disconnect(); resize.disconnect(); };
  }, [reviews.length]);

  if (!reviews.length) return null;

  return (
    <section className="section reviews-section" id="reviews" aria-roledescription="carousel" aria-label="Customer reviews" ref={sectionRef}>
      <div className="wrap">
        <div className="section-intro"><div><h2>Customer reviews</h2></div></div>
        <div className="reviews review-carousel-track" id="review-track" role="list" tabIndex={0} aria-label="Ring customer reviews">
          {reviews.map((review, index) => (
            <article className="review" role="listitem" aria-label={`Review ${index + 1} of ${reviews.length}`} key={review.id}>
              <div className="stars" aria-label={`${review.rating} out of 5 stars`}>
                <span aria-hidden="true">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>{' '}
                <span className="small">{review.rating.toFixed(1)}</span>
              </div>
              <blockquote>“{review.quote}”</blockquote>
              <div className="person">{review.name}<span className="date">{review.date}</span></div>
              <a href={review.productHref} target="_blank" rel="noopener">
                {review.image ? (
                  // Shopify owns this product photo; use the current catalogue URL.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={review.image.url} alt={review.image.alt} width={46} height={46} loading="lazy" />
                ) : null}
                <span>{review.productTitle}<br /><span className="small">Read product reviews →</span></span>
              </a>
            </article>
          ))}
        </div>
        <div className="review-controls" role="group" aria-label="Review navigation">
          <span className="review-status" id="review-status" role="status" aria-live="off">1 of {reviews.length}</span>
          <button className="review-toggle" id="review-toggle" type="button" aria-label="Pause review rotation" aria-controls="review-track">Pause</button>
          <button className="review-nav-button" id="review-prev" type="button" aria-label="Previous reviews" aria-controls="review-track">←</button>
          <button className="review-nav-button" id="review-next" type="button" aria-label="Next reviews" aria-controls="review-track">→</button>
        </div>
      </div>
    </section>
  );
}
