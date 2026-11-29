function formatPrice(cents) {
  return `£${(cents / 100).toFixed(2)}`
}

export default function Cart({ items, products, onChangeQuantity, onCheckout, checkingOut, error, storeEnabled }) {
  const lines = items
    .map(({ productId, quantity }) => {
      const product = products.find((p) => p.id === productId)
      return product ? { product, quantity } : null
    })
    .filter(Boolean)

  const subtotalCents = lines.reduce((sum, l) => sum + l.product.price_cents * l.quantity, 0)
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0)

  return (
    <div className="store-cart">
      <h2 className="store-cart-heading">
        Your Cart {itemCount > 0 && <span className="store-cart-count">({itemCount})</span>}
      </h2>

      {lines.length === 0 ? (
        <p className="store-cart-empty">Your cart is empty.</p>
      ) : (
        <>
          <div className="store-cart-lines">
            {lines.map(({ product, quantity }) => (
              <div className="store-cart-line" key={product.id}>
                <div className="store-cart-line-info">
                  <span className="store-cart-line-title">{product.title}</span>
                  <span className="store-cart-line-price">{formatPrice(product.price_cents * quantity)}</span>
                </div>
                <div className="store-qty-stepper">
                  <button type="button" onClick={() => onChangeQuantity(product.id, quantity - 1)}>
                    −
                  </button>
                  <span>{quantity}</span>
                  <button
                    type="button"
                    onClick={() => onChangeQuantity(product.id, quantity + 1)}
                    disabled={quantity >= product.stock_quantity}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="store-cart-subtotal">
            <span>Subtotal</span>
            <span>{formatPrice(subtotalCents)}</span>
          </div>

          {!storeEnabled && (
            <p className="store-cart-notice">Checkout isn't switched on yet — card payments are still being set up.</p>
          )}
          {error && <p className="store-cart-error">{error}</p>}

          <button
            type="button"
            className="btn btn-primary store-checkout-btn"
            onClick={onCheckout}
            disabled={checkingOut || !storeEnabled}
          >
            {checkingOut ? 'Redirecting…' : 'Checkout'}
          </button>
        </>
      )}
    </div>
  )
}
