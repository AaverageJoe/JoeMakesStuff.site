import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import StoreLogo from '../store/StoreLogo'
import ProductCard from '../store/ProductCard'
import Cart from '../store/Cart'
import Lightbox from '../components/Lightbox'
import '../store/store.css'

const CART_STORAGE_KEY = 'jms-store-cart'

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export default function StorePage() {
  const [products, setProducts] = useState(null)
  const [storeEnabled, setStoreEnabled] = useState(false)
  const [cart, setCart] = useState(loadCart)
  const [gallery, setGallery] = useState(null) // { images, index }
  const [checkingOut, setCheckingOut] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    api
      .getStoreProducts()
      .then(setProducts)
      .catch(() => setLoadError(true))
    api
      .getStoreStatus()
      .then((s) => setStoreEnabled(s.configured))
      .catch(() => setStoreEnabled(false))
  }, [])

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart))
  }, [cart])

  const handleAdd = (productId, quantity) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === productId)
      if (existing) {
        return prev.map((i) => (i.productId === productId ? { ...i, quantity: i.quantity + quantity } : i))
      }
      return [...prev, { productId, quantity }]
    })
  }

  const handleChangeQuantity = (productId, quantity) => {
    setCart((prev) => {
      if (quantity <= 0) return prev.filter((i) => i.productId !== productId)
      return prev.map((i) => (i.productId === productId ? { ...i, quantity } : i))
    })
  }

  const handleOpenGallery = (product) => {
    const images = [
      ...(product.showcase_image ? [{ url: product.showcase_image, kind: 'image' }] : []),
      ...product.gallery.map((g) => ({ url: g.url, kind: 'image' })),
    ]
    if (images.length === 0) return
    setGallery({ images, index: 0 })
  }

  const handleCheckout = async () => {
    setCheckingOut(true)
    setCheckoutError('')
    try {
      const { url } = await api.checkoutStore(cart)
      window.location.href = url
    } catch (err) {
      setCheckoutError(err.message)
      setCheckingOut(false)
    }
  }

  const quantityInCart = useMemo(() => {
    const map = new Map()
    for (const item of cart) map.set(item.productId, item.quantity)
    return map
  }, [cart])

  return (
    <section id="storebeta">
      <div className="container store-container">
        <header className="store-header">
          <StoreLogo />
          <p className="store-intro">
            A small selection of things made by Joe — limited stock, while supplies last.
          </p>
        </header>

        {loadError && <p className="store-cart-error">Couldn't load the store right now — try again shortly.</p>}

        {!loadError && products === null && <p className="store-loading">Loading products…</p>}

        {products?.length === 0 && <p className="store-loading">No products listed yet — check back soon.</p>}

        {products && products.length > 0 && (
          <div className="store-layout">
            <div className="store-grid">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  quantityInCart={quantityInCart.get(product.id) || 0}
                  onAdd={handleAdd}
                  onChangeQuantity={handleChangeQuantity}
                  onOpenGallery={handleOpenGallery}
                />
              ))}
            </div>

            <Cart
              items={cart}
              products={products}
              onChangeQuantity={handleChangeQuantity}
              onCheckout={handleCheckout}
              checkingOut={checkingOut}
              error={checkoutError}
              storeEnabled={storeEnabled}
            />
          </div>
        )}
      </div>

      {gallery && (
        <Lightbox
          images={gallery.images}
          index={gallery.index}
          onClose={() => setGallery(null)}
          onNavigate={(index) => setGallery((g) => ({ ...g, index }))}
        />
      )}
    </section>
  )
}
