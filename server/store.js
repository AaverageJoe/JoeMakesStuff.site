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

  // Flat-rate tiers, admin-managed from Admin → Store → Shipping — shown as
  // a radio choice on Stripe's own hosted page, not built as a custom form
  // on this site. amount_total_cents above is just the product subtotal;
  // it gets corrected to the real grand total (products + whichever
  // shipping tier they pick) once the webhook confirms payment.
  const shippingRates = db
    .prepare(`SELECT * FROM store_shipping_rates WHERE visible = 1 ORDER BY sort_order, id`)
    .all()
  const shippingOptions = shippingRates.map((rate) => ({
    shipping_rate_data: {
      type: 'fixed_amount',
      fixed_amount: { amount: rate.price_cents, currency: CURRENCY },
      display_name: rate.title,
    },
  }))

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: lineItems,
    success_url: successUrl,
    cancel_url: cancelUrl,
    shipping_address_collection: { allowed_countries: ['GB', 'US', 'CA', 'AU', 'IE'] },
    shipping_options: shippingOptions.length > 0 ? shippingOptions : undefined,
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
export async function fulfillCheckoutSession(session) {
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

  // The tier the customer actually picked — Checkout only tells us the ID
  // of the (session-scoped) rate it auto-created from our shipping_rate_data,
  // so look it up for a human-readable label rather than storing just an ID.
  let shippingLabel = null
  const shippingRateId = session.shipping_cost?.shipping_rate
  if (shippingRateId) {
    try {
      const stripe = getStripe()
      const rate = await stripe.shippingRates.retrieve(shippingRateId)
      shippingLabel = rate.display_name
    } catch (err) {
      console.warn('[store] Could not look up shipping rate details:', err.message)
    }
  }

  const updateOrder = db.prepare(
    `UPDATE store_orders
     SET status = 'paid', stripe_payment_intent = ?, customer_name = ?, customer_email = ?,
         shipping_address = ?, amount_total_cents = ?, shipping_cents = ?, shipping_label = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  )
  updateOrder.run(
    session.payment_intent || null,
    session.shipping_details?.name || session.customer_details?.name || null,
    session.customer_details?.email || null,
    shippingAddress,
    session.amount_total ?? order.amount_total_cents,
    session.shipping_cost?.amount_total ?? null,
    shippingLabel,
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

// ---------- Admin order actions: email + refund ----------
export function isEmailConfigured() {
  return !!process.env.RESEND_API_KEY
}

// Plain fetch against Resend's API, same approach as the (since-reverted)
// contact form integration — no SDK needed for a single call type. Stays
// inactive with a clear error until RESEND_API_KEY is set, same
// graceful-degradation pattern as Stripe above.
async function sendOrderEmail({ to, subject, text }) {
  if (!isEmailConfigured()) {
    throw new Error('Email is not set up yet — add RESEND_API_KEY in .env to enable this.')
  }
  const fromEmail = process.env.STORE_FROM_EMAIL || 'onboarding@resend.dev'
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: fromEmail, to, subject, text }),
  })
  if (!resp.ok) {
    const body = await resp.text().catch(() => '')
    throw new Error(`Failed to send email (${resp.status}): ${body}`)
  }
}

function requireOrderWithEmail(orderId) {
  const order = db.prepare(`SELECT * FROM store_orders WHERE id = ?`).get(orderId)
  if (!order) throw new Error('Order not found.')
  if (!order.customer_email) throw new Error('This order has no customer email on file.')
  return order
}

export async function sendShippingNotification(orderId) {
  const order = requireOrderWithEmail(orderId)
  const items = db.prepare(`SELECT * FROM store_order_items WHERE order_id = ?`).all(orderId)
  const itemLines = items.map((i) => `${i.quantity}x ${i.title}`).join('\n')
  await sendOrderEmail({
    to: order.customer_email,
    subject: 'Your order is on its way!',
    text: `Hi ${order.customer_name || 'there'},\n\nGood news — your order is on its way:\n\n${itemLines}\n\nThanks for your order!`,
  })
}

export async function sendCustomerMessage(orderId, message) {
  const order = requireOrderWithEmail(orderId)
  await sendOrderEmail({
    to: order.customer_email,
    subject: 'A message about your order',
    text: message,
  })
}

// Full refund only — if a partial refund is ever needed, it's a quick job
// directly in the Stripe dashboard rather than extra UI for a rare case.
// Deliberately does not restore stock_quantity: a refund doesn't always
// mean the item physically comes back (goodwill refund, damaged item), so
// restocking is left as a manual decision in the product editor.
export async function refundOrder(orderId) {
  const stripe = getStripe()
  if (!stripe) throw new Error('Store payments are not configured.')

  const order = db.prepare(`SELECT * FROM store_orders WHERE id = ?`).get(orderId)
  if (!order) throw new Error('Order not found.')
  if (order.status === 'refunded') throw new Error('This order has already been refunded.')
  if (order.status !== 'paid' && order.status !== 'fulfilled') {
    throw new Error('Only a paid order can be refunded.')
  }
  if (!order.stripe_payment_intent) throw new Error('No payment on file to refund for this order.')

  await stripe.refunds.create({ payment_intent: order.stripe_payment_intent })
  db.prepare(`UPDATE store_orders SET status = 'refunded', updated_at = datetime('now') WHERE id = ?`).run(orderId)
}
