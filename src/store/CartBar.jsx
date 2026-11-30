import { useState } from 'react'
import { api } from '../api'
import { formatPrice, effectivePriceCents } from './Price'

export default function CartBar({ cart, products, onChangeQuantity, storeEnabled }) {
  const [open, setOpen] = useState(false)
  const [checkingOut, setCheckingOut] = useState(false)
  const [error, setError] = useState('')

  const lines = cart
    .map(({ productId, quantity }) => {
      const product = products.find((p) => p.id === productId)
      return product ? { product, quantity } : null
    })
    .filter(Boolean)

  const subtotalCents = lines.reduce((sum, l) => sum + effectivePriceCents(l.product) * l.quantity, 0)
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0)

  const handleCheckout = async () => {
    setCheckingOut(true)
    setError('')
    try {
      const { url } = await api.checkoutStore(cart)
      if (!url) throw new Error('No checkout URL came back — try again in a moment.')
      window.location.href = url
    } catch (err) {
      console.error('[store] Checkout failed:', err)
      // Surface the failure by opening the dropdown — a silent, swallowed
      // error here is exactly what made a real failure (e.g. stock changed
      // underneath a stale cart) look like the button "did nothing".
      setOpen(true)
      setError(err.message || 'Something went wrong starting checkout.')
      setCheckingOut(false)
    }
  }

  return (
    <div className="store-cart-bar">
      <button
        type="button"
        className="store-cart-bar-toggle"
        onClick={() => setOpen((v) => !v)}
        disabled={itemCount === 0}
      >
        <span className="store-cart-bar-icon" aria-hidden="true">
          🛒
        </span>
        {itemCount > 0 ? `${itemCount} item${itemCount === 1 ? '' : 's'} · ${formatPrice(subtotalCents)}` : 'Cart empty'}
      </button>
      <button
        type="button"
        className="btn btn-primary store-cart-bar-checkout"
        onClick={handleCheckout}
        disabled={itemCount === 0 || checkingOut || !storeEnabled}
        title={!storeEnabled ? "Checkout isn't switched on yet" : undefined}
      >
        {checkingOut ? 'Redirecting…' : 'Checkout'}
      </button>

      {error && !open && <p className="store-cart-error store-cart-error-bar">{error}</p>}

      {open && lines.length > 0 && (
        <div className="store-cart-dropdown">
          {lines.map(({ product, quantity }) => (
            <div className="store-cart-line" key={product.id}>
              <div className="store-cart-line-info">
                <span className="store-cart-line-title">{product.title}</span>
                <span className="store-cart-line-price">{formatPrice(effectivePriceCents(product) * quantity)}</span>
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
          <p className="store-cart-notice">Postage, where it applies, is already included in the prices above.</p>
          {error && <p className="store-cart-error">{error}</p>}
        </div>
      )}
    </div>
  )
}
