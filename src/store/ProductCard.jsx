import { useState } from 'react'
import { Link } from '../router'
import Price from './Price'
import { fulfillmentLabel } from './fulfillment'

export default function ProductCard({ product, quantityInCart, onAdd, onChangeQuantity }) {
  const [qty, setQty] = useState(1)
  const soldOut = product.stock_quantity <= 0
  const maxAddable = Math.max(0, product.stock_quantity - quantityInCart)
  const href = `/storebeta/product/${product.id}`
  const fulfillment = fulfillmentLabel(product.fulfillment_type)

  return (
    <div className={`store-card ${soldOut ? 'is-sold-out' : ''}`}>
      <Link to={href} className="store-card-media" aria-label={`View ${product.title}`}>
        {product.showcase_image ? (
          <img src={product.showcase_image} alt={product.title} loading="lazy" />
        ) : (
          <div className="store-card-placeholder">No photo yet</div>
        )}
        {soldOut && <div className="store-card-badge">Sold Out</div>}
      </Link>

      <div className="store-card-body">
        <h3 className="store-card-title">
          <Link to={href}>{product.title}</Link>
        </h3>
        <div className="store-card-price">
          <Price product={product} />
        </div>
        {fulfillment && <div className="store-fulfillment-tag">{fulfillment}</div>}
        {product.description && <p className="store-card-desc">{product.description}</p>}

        {!soldOut && (
          <div className="store-card-actions">
            {quantityInCart > 0 ? (
              <div className="store-qty-stepper">
                <button type="button" onClick={() => onChangeQuantity(product.id, quantityInCart - 1)}>
                  −
                </button>
                <span>{quantityInCart} in cart</span>
                <button
                  type="button"
                  onClick={() => onChangeQuantity(product.id, quantityInCart + 1)}
                  disabled={quantityInCart >= product.stock_quantity}
                >
                  +
                </button>
              </div>
            ) : (
              <>
                {product.stock_quantity > 1 && (
                  <select
                    className="store-qty-select"
                    value={qty}
                    onChange={(e) => setQty(Number(e.target.value))}
                    aria-label={`Quantity of ${product.title}`}
                  >
                    {Array.from({ length: Math.min(product.stock_quantity, 10) }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  className="btn btn-primary store-add-btn"
                  onClick={() => onAdd(product.id, qty)}
                  disabled={maxAddable <= 0}
                >
                  Add to cart
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
