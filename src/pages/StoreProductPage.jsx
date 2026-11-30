import { useEffect, useState } from 'react'
import { api } from '../api'
import { Link } from '../router'
import { useCart } from '../store/useCart'
import Lightbox from '../components/Lightbox'
import Price, { formatPrice } from '../store/Price'
import CartBar from '../store/CartBar'
import { fulfillmentLabel } from '../store/fulfillment'
import '../store/store.css'

export default function StoreProductPage({ id }) {
  const [product, setProduct] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [activeImage, setActiveImage] = useState(0)
  const [lightboxIndex, setLightboxIndex] = useState(null)
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)
  const [allProducts, setAllProducts] = useState([])
  const [storeEnabled, setStoreEnabled] = useState(false)
  const { cart, add, changeQuantity, pruneInvalid } = useCart()

  useEffect(() => {
    setProduct(null)
    setNotFound(false)
    setActiveImage(0)
    setAdded(false)
    api
      .getStoreProduct(id)
      .then(setProduct)
      .catch(() => setNotFound(true))
  }, [id])

  // The cart bar needs the full catalogue (to resolve titles/prices for
  // whatever's already in the cart, not just the product being viewed) and
  // checkout status — same data StorePage fetches, so the checkout button
  // works identically here. Also prunes any cart item for a product that's
  // since been deleted — otherwise it lingers invisibly and keeps failing
  // checkout with "no longer available" forever.
  useEffect(() => {
    api
      .getStoreProducts()
      .then((data) => {
        setAllProducts(data)
        pruneInvalid(data.map((p) => p.id))
      })
      .catch(() => {})
    api
      .getStoreStatus()
      .then((s) => setStoreEnabled(s.configured))
      .catch(() => setStoreEnabled(false))
  }, [])

  if (notFound) {
    return (
      <section id="storebeta">
        <div className="container store-container">
          <Link to="/storebeta" className="store-back-link">
            ← Back to store
          </Link>
          <p>That product isn't available anymore.</p>
        </div>
      </section>
    )
  }

  if (!product) {
    return (
      <section id="storebeta">
        <div className="container store-container">
          <p className="store-loading">Loading…</p>
        </div>
      </section>
    )
  }

  const images = [
    ...(product.showcase_image ? [{ url: product.showcase_image, kind: 'image' }] : []),
    ...product.gallery.map((g) => ({ url: g.url, kind: 'image' })),
  ]
  const soldOut = product.stock_quantity <= 0
  const quantityInCart = cart.find((i) => i.productId === product.id)?.quantity || 0
  const maxAddable = Math.max(0, product.stock_quantity - quantityInCart)
  const productOnlyCents =
    product.sale_price_cents != null && product.sale_price_cents < product.price_cents
      ? product.sale_price_cents
      : product.price_cents
  const showPostageBreakdown = product.fulfillment_type === 'shippable' && product.postage_cents > 0

  const handleAdd = () => {
    add(product.id, qty)
    setAdded(true)
  }

  return (
    <section id="storebeta">
      <div className="container store-container">
        <div className="store-detail-header">
          <Link to="/storebeta" className="store-back-link">
            ← Back to store
          </Link>
          {allProducts.length > 0 && (
            <CartBar cart={cart} products={allProducts} onChangeQuantity={changeQuantity} storeEnabled={storeEnabled} />
          )}
        </div>

        <div className="store-detail">
          <div className="store-detail-gallery">
            <button
              type="button"
              className="store-detail-main-image"
              onClick={() => images.length > 0 && setLightboxIndex(activeImage)}
            >
              {images[activeImage] ? (
                <img src={images[activeImage].url} alt={product.title} />
              ) : (
                <div className="store-card-placeholder">No photo yet</div>
              )}
              {soldOut && <div className="store-card-badge">Sold Out</div>}
            </button>

            {images.length > 1 && (
              <div className="store-detail-thumbs">
                {images.map((img, i) => (
                  <button
                    type="button"
                    key={img.url}
                    className={`store-detail-thumb ${i === activeImage ? 'active' : ''}`}
                    onClick={() => setActiveImage(i)}
                  >
                    <img src={img.url} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="store-detail-info">
            <h1 className="store-detail-title">{product.title}</h1>
            <div className="store-detail-price">
              <Price product={product} />
            </div>
            {showPostageBreakdown && (
              <p className="store-price-breakdown">
                Product {formatPrice(productOnlyCents)} + Postage {formatPrice(product.postage_cents)}
              </p>
            )}
            {fulfillmentLabel(product.fulfillment_type) && (
              <div className="store-fulfillment-tag">{fulfillmentLabel(product.fulfillment_type)}</div>
            )}
            {product.description && <p className="store-detail-desc">{product.description}</p>}

            {soldOut ? (
              <p className="store-cart-notice">Sold out.</p>
            ) : (
              <div className="store-detail-actions">
                {product.stock_quantity > 1 && (
                  <select
                    className="store-qty-select"
                    value={qty}
                    onChange={(e) => setQty(Number(e.target.value))}
                    aria-label={`Quantity of ${product.title}`}
                  >
                    {Array.from({ length: Math.min(maxAddable || 1, 10) }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  className="btn btn-primary store-add-btn"
                  onClick={handleAdd}
                  disabled={maxAddable <= 0}
                >
                  Add to cart
                </button>
              </div>
            )}

            {added && (
              <div className="store-detail-added">
                <span>Added to cart.</span>
                <div className="store-qty-stepper">
                  <button type="button" onClick={() => changeQuantity(product.id, quantityInCart - 1)}>
                    −
                  </button>
                  <span>{quantityInCart} in cart</span>
                  <button
                    type="button"
                    onClick={() => changeQuantity(product.id, quantityInCart + 1)}
                    disabled={quantityInCart >= product.stock_quantity}
                  >
                    +
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {lightboxIndex !== null && (
        <Lightbox images={images} index={lightboxIndex} onClose={() => setLightboxIndex(null)} onNavigate={setLightboxIndex} />
      )}
    </section>
  )
}
