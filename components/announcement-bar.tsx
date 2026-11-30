'use client';

import { useEffect, useState } from 'react';

// New Zealand daylight time: Wednesday 2 December, 11:59 pm.
const SALE_END = Date.parse('2026-12-02T23:59:00+13:00');

const MESSAGES = [
  'Complimentary NZ shipping over $300',
  'NZ-owned & operated · Ships from Auckland',
  'AU shipping available',
  '6-month warranty on all pieces',
  'Unsure of your ring size? Start with our ring sizer',
];

const SEPARATOR = <span className="mx-6 opacity-20">◇</span>;

function MessageList() {
  return (
    <span className="flex shrink-0 items-center whitespace-nowrap" aria-hidden>
      {MESSAGES.map((msg, i) => (
        <span key={i} className="flex items-center">
          {msg}
          {SEPARATOR}
        </span>
      ))}
    </span>
  );
}

export default function AnnouncementBar() {
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);

  useEffect(() => {
    const updateCountdown = () => {
      setSecondsRemaining(Math.max(0, Math.ceil((SALE_END - Date.now()) / 1000)));
    };
    const initialUpdate = window.setTimeout(updateCountdown, 0);
    const interval = window.setInterval(updateCountdown, 1000);
    return () => {
      window.clearTimeout(initialUpdate);
      window.clearInterval(interval);
    };
  }, []);

  const countdown = secondsRemaining === null
    ? null
    : [
        [Math.floor(secondsRemaining / 86400), 'd'],
        [Math.floor(secondsRemaining / 3600) % 24, 'h'],
        [Math.floor(secondsRemaining / 60) % 60, 'm'],
        [secondsRemaining % 60, 's'],
      ].map(([value, unit]) => `${String(value).padStart(2, '0')}${unit}`).join(' : ');

  return (
    <div className="border-b border-charcoal/12">
      <div className="bg-cream text-charcoal text-[12px] tracking-[0.04em] py-2.5 overflow-hidden">
        <div className="announcement-marquee-track">
          <MessageList />
          <MessageList />
        </div>
      </div>
      {secondsRemaining !== 0 && (
        <div className="border-y border-gold/45 bg-charcoal px-4 py-3 text-center font-sans text-cream">
          <p className="mx-auto max-w-5xl text-[15px] font-medium leading-relaxed tracking-[0.03em] sm:text-[17px]">
            Black Friday Sale | Up to 25% OFF Sitewide
          </p>
          <div className="mt-1 flex flex-col items-center justify-center gap-1 text-[11px] font-light leading-relaxed tracking-[0.02em] sm:flex-row sm:gap-4 sm:text-[12px]">
            <p>
              Ends <time dateTime="2026-12-02T23:59:00+13:00">Wednesday, 2 December</time>
            </p>
            <span role="timer" aria-label="Time remaining in the Black Friday sale" className="min-w-[174px] whitespace-nowrap font-medium tabular-nums">
              {countdown ?? '\u00a0'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
