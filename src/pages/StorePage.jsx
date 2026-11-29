import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { useCopy } from '../copy'
import StoreLogo from '../store/StoreLogo'
import ProductCard from '../store/ProductCard'
import CartBar from '../store/CartBar'
import StoreGroupTabs from '../store/StoreGroupTabs'
import { useCart } from '../store/useCart'
import '../store/store.css'

export default function StorePage() {
  const [products, setProducts] = useState(null)
  const [groups, setGroups] = useState([])
  const [activeGroupId, setActiveGroupId] = useState(null)
  const [storeEnabled, setStoreEnabled] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const { cart, add, changeQuantity } = useCart()
  const { copy } = useCopy()

  useEffect(() => {
    api
      .getStoreProducts()
      .then(setProducts)
      .catch(() => setLoadError(true))
    api.getStoreGroups().then(setGroups).catch(() => {})
    api
      .getStoreStatus()
      .then((s) => setStoreEnabled(s.configured))
      .catch(() => setStoreEnabled(false))
  }, [])

  const quantityInCart = useMemo(() => {
    const map = new Map()
    for (const item of cart) map.set(item.productId, item.quantity)
    return map
  }, [cart])

  const visibleProducts = useMemo(() => {
    if (!products) return products
    if (activeGroupId === null) return products
    return products.filter((p) => p.groupIds.includes(activeGroupId))
  }, [products, activeGroupId])

  return (
    <section id="storebeta">
      <div className="container store-container">
        <header className="store-header">
          <StoreLogo />
          <p className="store-intro">{copy.store_intro}</p>
          {products && (
            <CartBar cart={cart} products={products} onChangeQuantity={changeQuantity} storeEnabled={storeEnabled} />
          )}
        </header>

        {loadError && <p className="store-cart-error">Couldn't load the store right now — try again shortly.</p>}

        {!loadError && products === null && <p className="store-loading">Loading products…</p>}

        {products?.length === 0 && <p className="store-loading">No products listed yet — check back soon.</p>}

        {products && products.length > 0 && (
          <>
            <StoreGroupTabs groups={groups} activeGroupId={activeGroupId} onSelect={setActiveGroupId} />

            {visibleProducts.length === 0 ? (
              <p className="store-loading">Nothing in this group yet.</p>
            ) : (
              <div className="store-grid">
                {visibleProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    quantityInCart={quantityInCart.get(product.id) || 0}
                    onAdd={add}
                    onChangeQuantity={changeQuantity}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
