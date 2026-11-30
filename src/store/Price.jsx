export function formatPrice(cents) {
  return `£${(cents / 100).toFixed(2)}`
}

function postageCents(product) {
  return product.fulfillment_type === 'shippable' ? product.postage_cents || 0 : 0
}

// The price actually charged — the sale price when one's set and genuinely
// lower, otherwise the regular price, plus postage for a shippable product
// (folded straight in, not charged as a separate checkout step). Cart/
// checkout totals must use this, never price_cents directly. Mirrors
// server/store.js's effectivePriceCents; keep the two in sync.
export function effectivePriceCents(product) {
  const base =
    product.sale_price_cents != null && product.sale_price_cents < product.price_cents
      ? product.sale_price_cents
      : product.price_cents
  return base + postageCents(product)
}

export default function Price({ product }) {
  const postage = postageCents(product)
  const onSale = product.sale_price_cents != null && product.sale_price_cents < product.price_cents
  if (!onSale) return formatPrice(product.price_cents + postage)
  return (
    <>
      <span className="store-price-original">{formatPrice(product.price_cents + postage)}</span>
      <span>{formatPrice(product.sale_price_cents + postage)}</span>
    </>
  )
}
