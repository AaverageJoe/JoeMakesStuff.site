import Stripe from 'stripe'
import { db } from './db.js'

const CURRENCY = 'gbp'

let stripeClient = null
function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null
  if (!stripeClient) stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY)
  return stripeClient
}

export function isStripeConfigured() {
  return !!process.env.STRIPE_SECRET_KEY
}

export function formatPrice(cents) {
  return `£${(cents / 100).toFixed(2)}`
}

// The price actually charged — the sale price when one's set and genuinely
// lower than the regular price, otherwise the regular price. Mirrors
// src/store/Price.jsx's effectivePriceCents; keep the two in sync.
function effectivePriceCents(product) {
  if (product.sale_price_cents != null && product.sale_price_cents < product.price_cents) {
    return product.sale_price_cents
  }
  return product.price_cents
}

// Re-checks current stock against the DB (never trusts client-submitted
// prices or quantities) and builds the Stripe line items + a snapshot of
// each item for the order record. Throws a plain Error with a user-facing
// message if anything in the cart is no longer available.
function buildLineItems(items) {
  const lineItems = []
  const orderItems = []
  let amountTotal = 0

  for (const { productId, quantity } of items) {
    const qty = Math.max(1, Math.min(50, Math.floor(Number(quantity) || 0)))
    const product = db.prepare(`SELECT * FROM store_products WHERE id = ? AND visible = 1`).get(productId)
    if (!product) throw new Error('One of the items in your cart is no longer available.')
    if (product.stock_quantity < qty) {
      throw new Error(`Only ${product.stock_quantity} of "${product.title}" left in stock.`)
    }

    const unitPrice = effectivePriceCents(product)
    lineItems.push({
      price_data: {
        currency: CURRENCY,
        unit_amount: unitPrice,
        product_data: {
          name: product.title,
          images: product.showcase_image ? [absoluteUrl(product.showcase_image)] : undefined,
        },
      },
      quantity: qty,
    })
    orderItems.push({
      productId: product.id,
      title: product.title,
      unitPriceCents: unitPrice,
      quantity: qty,
    })
    amountTotal += unitPrice * qty
  }

  return { lineItems, orderItems, amountTotal }
}

function absoluteUrl(path) {
  const siteUrl = (process.env.SITE_URL || 'https://www.joemakesstuff.co.uk').replace(/\/$/, '')
  if (!path) return null
  if (/^https?:\/\//.test(path)) return path
  return `${siteUrl}${path.startsWith('/') ? '' : '/'}${path}`
}

// Creates a pending order row + its line items, then a Stripe Checkout
// Session pointing back at it via metadata. Stock isn't touched yet — only
// the webhook, once Stripe confirms payment, decrements it. That keeps an
// abandoned checkout from permanently locking up stock, at the cost of a
// small race window between two shoppers checking out the last unit at the
// same moment — acceptable for a small, low-traffic beta store.
export async function createCheckoutSession({ items, successUrl, cancelUrl }) {
  const stripe = getStripe()
  if (!stripe) throw new Error('Store payments are not configured yet.')
  if (!Array.isArray(items) || items.length === 0) throw new Error('Your cart is empty.')

  const { lineItems, orderItems, amountTotal } = buildLineItems(items)

  const insertOrder = db.prepare(
    `INSERT INTO store_orders (status, amount_total_cents) VALUES ('pending', ?)`
  )
  const { lastInsertRowid: orderId } = insertOrder.run(amountTotal)

  const insertItem = db.prepare(
    `INSERT INTO store_order_items (order_id, product_id, title, unit_price_cents, quantity) VALUES (?, ?, ?, ?, ?)`
  )
  for (const item of orderItems) {
    insertItem.run(orderId, item.productId, item.title, item.unitPriceCents, item.quantity)
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: lineItems,
    success_url: successUrl,
    cancel_url: cancelUrl,
    shipping_address_collection: { allowed_countries: ['GB', 'US', 'CA', 'AU', 'IE'] },
    metadata: { order_id: String(orderId) },
  })

  db.prepare(`UPDATE store_orders SET stripe_session_id = ?, updated_at = datetime('now') WHERE id = ?`).run(
    session.id,
    orderId
  )

  return { url: session.url, orderId }
}

export function constructWebhookEvent(rawBody, signature) {
  const stripe = getStripe()
  if (!stripe) throw new Error('Store payments are not configured.')
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET is not set.')
  return stripe.webhooks.constructEvent(rawBody, signature, secret)
}

// Idempotent on purpose — Stripe retries webhook deliveries, and this may
// run more than once for the same session.
export function fulfillCheckoutSession(session) {
  const order = db.prepare(`SELECT * FROM store_orders WHERE stripe_session_id = ?`).get(session.id)
  if (!order) {
    console.warn(`[store] Webhook for unknown session ${session.id}`)
    return
  }
  if (order.status === 'paid') return // already fulfilled

  const shippingAddress = session.shipping_details
    ? JSON.stringify(session.shipping_details)
    : session.customer_details?.address
      ? JSON.stringify({ name: session.customer_details.name, address: session.customer_details.address })
      : null

  const updateOrder = db.prepare(
    `UPDATE store_orders
     SET status = 'paid', stripe_payment_intent = ?, customer_name = ?, customer_email = ?,
         shipping_address = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
  updateOrder.run(
    session.payment_intent || null,
    session.shipping_details?.name || session.customer_details?.name || null,
    session.customer_details?.email || null,
    shippingAddress,
    order.id
  )

  const items = db.prepare(`SELECT * FROM store_order_items WHERE order_id = ?`).all(order.id)
  const decrementStock = db.prepare(
    `UPDATE store_products SET stock_quantity = MAX(0, stock_quantity - ?), updated_at = datetime('now') WHERE id = ?`
  )
  for (const item of items) {
    if (item.product_id) decrementStock.run(item.quantity, item.product_id)
  }
}
