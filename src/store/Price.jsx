export function formatPrice(cents) {
  return `£${(cents / 100).toFixed(2)}`
}

// The price actually charged — the sale price when one's set and genuinely
// lower, otherwise the regular price. Cart/checkout totals must use this,
// never price_cents directly, once a discount is on.
export function effectivePriceCents(product) {
  if (product.sale_price_cents != null && product.sale_price_cents < product.price_cents) {
    return product.sale_price_cents
  }
  return product.price_cents
}

export default function Price({ product }) {
  const onSale = product.sale_price_cents != null && product.sale_price_cents < product.price_cents
  if (!onSale) return formatPrice(product.price_cents)
  return (
    <>
      <span className="store-price-original">{formatPrice(product.price_cents)}</span>
      <span>{formatPrice(product.sale_price_cents)}</span>
    </>
  )
}
