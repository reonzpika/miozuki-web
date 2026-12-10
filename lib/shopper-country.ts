export const SHOPPER_COUNTRY_COOKIE = 'miozuki-country';
export type ShopperCountry = 'NZ' | 'AU';

export function shopperCountry(value: string | undefined): ShopperCountry {
  return value === 'AU' ? 'AU' : 'NZ';
}
