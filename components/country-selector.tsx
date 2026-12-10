'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { SHOPPER_COUNTRY_COOKIE, shopperCountry } from '@/lib/shopper-country';

const subscribe = () => () => {};
const serverCountry = () => 'NZ' as const;
const browserCountry = () => shopperCountry(document.cookie.split('; ').find(value => value.startsWith(`${SHOPPER_COUNTRY_COOKIE}=`))?.split('=')[1]);

export default function CountrySelector() {
  const country = useSyncExternalStore(subscribe, browserCountry, serverCountry);
  const [changing, setChanging] = useState(false);
  useEffect(() => {
    const refreshCountry = () => {
      if (browserCountry() !== country) window.location.reload();
    };
    window.addEventListener('focus', refreshCountry);
    window.addEventListener('pageshow', refreshCountry);
    window.addEventListener('storage', refreshCountry);
    return () => {
      window.removeEventListener('focus', refreshCountry);
      window.removeEventListener('pageshow', refreshCountry);
      window.removeEventListener('storage', refreshCountry);
    };
  }, [country]);
  return (
    <select
      aria-label="Shopping country and currency"
      value={country}
      disabled={changing}
      onChange={event => {
        const next = shopperCountry(event.target.value);
        setChanging(true);
        document.cookie = `${SHOPPER_COUNTRY_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
        try { localStorage.setItem(SHOPPER_COUNTRY_COOKIE, next); } catch { /* cookie remains the authority */ }
        // A full navigation refreshes both server prices and the persisted cart.
        // Keep the cart ID and its items when changing country.
        window.location.reload();
      }}
      className="min-h-11 max-w-[5.5rem] shrink-0 bg-header-bg text-header-fg text-xs rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-header-fg/45 disabled:opacity-50"
    >
      <option value="NZ">NZ · NZD</option>
      <option value="AU">AU · AUD</option>
    </select>
  );
}
