import { useEffect, useState } from 'react'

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

// Persisted to localStorage, not a shared context — the store's router only
// ever has one page mounted at a time, so each page reading/writing the same
// storage key on mount/change is enough to make the cart survive navigating
// between the grid and a product's detail page.
export function useCart() {
  const [cart, setCart] = useState(loadCart)

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart))
  }, [cart])

  const add = (productId, quantity) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === productId)
      if (existing) {
        return prev.map((i) => (i.productId === productId ? { ...i, quantity: i.quantity + quantity } : i))
      }
      return [...prev, { productId, quantity }]
    })
  }

  const changeQuantity = (productId, quantity) => {
    setCart((prev) => {
      if (quantity <= 0) return prev.filter((i) => i.productId !== productId)
      return prev.map((i) => (i.productId === productId ? { ...i, quantity } : i))
    })
  }

  return { cart, add, changeQuantity }
}
