import type { ShopperCountry } from '@/lib/shopper-country';
import type { ShopifyResponse } from './types';
import type { StorefrontCredentials } from './credentials';

// ── Types aligned with storefront cart payloads ────────────────────────

export type CartAttribute = { key: string; value: string };

export interface CartLine {
  id: string;
  quantity: number;
  merchandise: {
    id: string;
    title: string;
    price: { amount: string; currencyCode: string };
    compareAtPrice?: { amount: string; currencyCode: string } | null;
    product: {
      id: string;
      title: string;
      handle: string;
      featuredImage: {
        url: string;
        altText: string | null;
        width: number;
        height: number;
      } | null;
    };
  };
}

export interface Cart {
  id: string;
  checkoutUrl: string;
  buyerIdentity: { countryCode: string | null };
  attributes?: CartAttribute[];
  totalQuantity: number;
  lines: { edges: { node: CartLine }[] };
  cost: {
    totalAmount: { amount: string; currencyCode: string };
    subtotalAmount: { amount: string; currencyCode: string };
  };
}

type ShopifyUserError = { field?: string[] | null; message: string };

// ── GraphQL ────────────────────────────────────────────────────────────

// The cart selection is inlined in full into each operation below (not
// interpolated) so the `/* GraphQL */` literals are statically parseable by
// graphql-codegen, which validates every field against the 2026-04 schema.

const CREATE_CART = /* GraphQL */ `
  mutation CartCreate($lines: [CartLineInput!], $country: CountryCode!) {
    cartCreate(input: { lines: $lines, buyerIdentity: { countryCode: $country } }) {
      cart {
        id
        checkoutUrl
        buyerIdentity { countryCode }
        attributes { key value }
        totalQuantity
        lines(first: 100) {
          edges {
            node {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price { amount currencyCode }
                  compareAtPrice { amount currencyCode }
                  product {
                    id
                    title
                    handle
                    featuredImage { url altText width height }
                  }
                }
              }
            }
          }
        }
        cost {
          totalAmount { amount currencyCode }
          subtotalAmount { amount currencyCode }
        }
      }
      userErrors { field message }
    }
  }
`;

const ADD_CART_LINES = /* GraphQL */ `
  mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
    cartLinesAdd(cartId: $cartId, lines: $lines) {
      cart {
        id
        checkoutUrl
        buyerIdentity { countryCode }
        attributes { key value }
        totalQuantity
        lines(first: 100) {
          edges {
            node {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price { amount currencyCode }
                  compareAtPrice { amount currencyCode }
                  product {
                    id
                    title
                    handle
                    featuredImage { url altText width height }
                  }
                }
              }
            }
          }
        }
        cost {
          totalAmount { amount currencyCode }
          subtotalAmount { amount currencyCode }
        }
      }
      userErrors { field message }
    }
  }
`;

const REMOVE_CART_LINES = /* GraphQL */ `
  mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!) {
    cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
      cart {
        id
        checkoutUrl
        buyerIdentity { countryCode }
        attributes { key value }
        totalQuantity
        lines(first: 100) {
          edges {
            node {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price { amount currencyCode }
                  compareAtPrice { amount currencyCode }
                  product {
                    id
                    title
                    handle
                    featuredImage { url altText width height }
                  }
                }
              }
            }
          }
        }
        cost {
          totalAmount { amount currencyCode }
          subtotalAmount { amount currencyCode }
        }
      }
      userErrors { field message }
    }
  }
`;

const UPDATE_CART_ATTRIBUTES = /* GraphQL */ `
  mutation CartAttributesUpdate($cartId: ID!, $attributes: [AttributeInput!]!) {
    cartAttributesUpdate(cartId: $cartId, attributes: $attributes) {
      cart {
        id
        checkoutUrl
        buyerIdentity { countryCode }
        attributes { key value }
        totalQuantity
        lines(first: 100) {
          edges {
            node {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price { amount currencyCode }
                  compareAtPrice { amount currencyCode }
                  product {
                    id
                    title
                    handle
                    featuredImage { url altText width height }
                  }
                }
              }
            }
          }
        }
        cost {
          totalAmount { amount currencyCode }
          subtotalAmount { amount currencyCode }
        }
      }
      userErrors { field message }
    }
  }
`;

const GET_CART = /* GraphQL */ `
  query GetCart($cartId: ID!) {
    cart(id: $cartId) {
      id
      checkoutUrl
      buyerIdentity { countryCode }
      attributes { key value }
      totalQuantity
      lines(first: 100) {
        edges {
          node {
            id
            quantity
            merchandise {
              ... on ProductVariant {
                id
                title
                price { amount currencyCode }
                compareAtPrice { amount currencyCode }
                product {
                  id
                  title
                  handle
                  featuredImage { url altText width height }
                }
              }
            }
          }
        }
      }
      cost {
        totalAmount { amount currencyCode }
        subtotalAmount { amount currencyCode }
      }
    }
  }
`;

const UPDATE_CART_COUNTRY = /* GraphQL */ `
  mutation CartCountryUpdate($cartId: ID!, $country: CountryCode!) {
    cartBuyerIdentityUpdate(cartId: $cartId, buyerIdentity: { countryCode: $country }) {
      cart {
      id
      checkoutUrl
      buyerIdentity { countryCode }
      attributes { key value }
      totalQuantity
      lines(first: 100) {
        edges {
          node {
            id
            quantity
            merchandise {
              ... on ProductVariant {
                id
                title
                price { amount currencyCode }
                compareAtPrice { amount currencyCode }
                product {
                  id
                  title
                  handle
                  featuredImage { url altText width height }
                }
              }
            }
          }
        }
      }
      cost {
        totalAmount { amount currencyCode }
        subtotalAmount { amount currencyCode }
      }
      }
      userErrors { field message }
    }
  }
`;

function throwOnUserErrors(userErrors: ShopifyUserError[] | undefined, fallback: string): never {
  if (userErrors?.length) {
    throw new Error(userErrors.map((e) => e.message).join(', '));
  }
  throw new Error(fallback);
}

async function storefrontRequest<T>(
  credentials: StorefrontCredentials,
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(credentials.graphqlUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': credentials.token,
    },
    body: JSON.stringify({ query, variables }),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Cart API error: ${res.status}`);
  }

  const json: ShopifyResponse<T> = await res.json();
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join(', '));
  }

  return json.data;
}

// ── Checkout domain rewrite ────────────────────────────────────────────
// In a headless setup the Storefront API returns checkoutUrl on the store's
// primary domain (miozuki.co.nz). After cutover that domain points at Vercel,
// which cannot serve Shopify checkout, so the checkout link must go to the
// Shopify-served checkout subdomain instead. Configuring the subdomain alone
// does NOT change the host the API returns (verified 20 Jun), so we rewrite it
// here. Inert when SHOPIFY_CHECKOUT_DOMAIN is unset.
const CHECKOUT_DOMAIN = process.env.SHOPIFY_CHECKOUT_DOMAIN?.trim();

function finalizeCheckoutUrl(cart: Cart): Cart {
  if (CHECKOUT_DOMAIN && cart.checkoutUrl) {
    try {
      const u = new URL(cart.checkoutUrl);
      u.host = CHECKOUT_DOMAIN;
      cart.checkoutUrl = u.toString();
    } catch {
      // leave checkoutUrl untouched if it is not a parseable URL
    }
  }
  return cart;
}

// ── Operations (server-only callers: Route Handler) ────────────────────

export async function storefrontCreateCart(
  credentials: StorefrontCredentials,
  variantId: string,
  quantity = 1,
  attributes: CartAttribute[] | undefined,
  country: ShopperCountry,
): Promise<Cart> {
  const line: Record<string, unknown> = { merchandiseId: variantId, quantity };
  if (attributes?.length) line.attributes = attributes;
  const data = await storefrontRequest<{
    cartCreate: { cart: Cart | null; userErrors: ShopifyUserError[] };
  }>(credentials, CREATE_CART, { lines: [line], country });

  const { cart, userErrors } = data.cartCreate;
  if (userErrors?.length) throwOnUserErrors(userErrors, "Cart mutation failed");
  if (cart) return finalizeCheckoutUrl(cart);
  throwOnUserErrors(userErrors, 'Could not create cart');
}

export async function storefrontAddCartLines(
  credentials: StorefrontCredentials,
  cartId: string,
  variantId: string,
  quantity = 1,
  attributes?: CartAttribute[]
): Promise<Cart> {
  const line: Record<string, unknown> = { merchandiseId: variantId, quantity };
  if (attributes?.length) line.attributes = attributes;
  const data = await storefrontRequest<{
    cartLinesAdd: { cart: Cart | null; userErrors: ShopifyUserError[] };
  }>(credentials, ADD_CART_LINES, { cartId, lines: [line] });

  const { cart, userErrors } = data.cartLinesAdd;
  if (userErrors?.length) throwOnUserErrors(userErrors, "Cart mutation failed");
  if (cart) return finalizeCheckoutUrl(cart);
  throwOnUserErrors(userErrors, 'Could not update cart');
}

export async function storefrontRemoveCartLines(
  credentials: StorefrontCredentials,
  cartId: string,
  lineIds: string[]
): Promise<Cart> {
  const data = await storefrontRequest<{
    cartLinesRemove: { cart: Cart | null; userErrors: ShopifyUserError[] };
  }>(credentials, REMOVE_CART_LINES, { cartId, lineIds });

  const { cart, userErrors } = data.cartLinesRemove;
  if (userErrors?.length) throwOnUserErrors(userErrors, "Cart mutation failed");
  if (cart) return finalizeCheckoutUrl(cart);
  throwOnUserErrors(userErrors, 'Could not remove line');
}

// Cart-level attributes (as opposed to the per-line `attributes` passed to
// storefrontCreateCart/storefrontAddCartLines above) are what Shopify carries
// onto the resulting order as note_attributes — this is the mechanism the
// attribution bridge relies on (see lib/attribution.ts).
export async function storefrontUpdateCartAttributes(
  credentials: StorefrontCredentials,
  cartId: string,
  attributes: CartAttribute[]
): Promise<Cart> {
  const data = await storefrontRequest<{
    cartAttributesUpdate: { cart: Cart | null; userErrors: ShopifyUserError[] };
  }>(credentials, UPDATE_CART_ATTRIBUTES, { cartId, attributes });

  const { cart, userErrors } = data.cartAttributesUpdate;
  if (userErrors?.length) throwOnUserErrors(userErrors, "Cart mutation failed");
  if (cart) return finalizeCheckoutUrl(cart);
  throwOnUserErrors(userErrors, 'Could not update cart attributes');
}

export async function storefrontGetCart(
  credentials: StorefrontCredentials,
  cartId: string
): Promise<Cart | null> {
  const data = await storefrontRequest<{ cart: Cart | null }>(credentials, GET_CART, {
    cartId,
  });
  return data.cart ? finalizeCheckoutUrl(data.cart) : null;
}

/** Synchronise old carts as well as new ones, without replacing items or attribution. */
export async function storefrontEnsureCartCountry(
  credentials: StorefrontCredentials,
  cartId: string,
  country: ShopperCountry,
): Promise<Cart | null> {
  const current = await storefrontGetCart(credentials, cartId);
  if (!current || current.buyerIdentity.countryCode === country) return current;
  const data = await storefrontRequest<{
    cartBuyerIdentityUpdate: { cart: Cart | null; userErrors: ShopifyUserError[] };
  }>(credentials, UPDATE_CART_COUNTRY, { cartId, country });
  const { cart, userErrors } = data.cartBuyerIdentityUpdate;
  if (userErrors?.length) throwOnUserErrors(userErrors, 'Could not update cart country');
  if (!cart || cart.buyerIdentity.countryCode !== country) throw new Error('Cart country was not confirmed');
  return finalizeCheckoutUrl(cart);
}
