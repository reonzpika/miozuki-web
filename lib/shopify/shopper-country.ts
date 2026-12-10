import 'server-only';
import { cookies } from 'next/headers';
import { SHOPPER_COUNTRY_COOKIE, shopperCountry } from '@/lib/shopper-country';

export async function getShopperCountry() {
  return shopperCountry((await cookies()).get(SHOPPER_COUNTRY_COOKIE)?.value);
}
