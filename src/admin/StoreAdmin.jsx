import { useEffect, useState } from 'react'
import { api } from '../api'
import StoreProductEditor from './StoreProductEditor'

function formatPrice(cents) {
  return `£${(cents / 100).toFixed(2)}`
}

function formatOrderTime(iso) {
  return new Date(`${iso.replace(' ', 'T')}Z`).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Stripe's shipping_details — a flat {name, address: {line1, line2, city,
// state, postal_code, country}} — with any field it didn't collect left
// null. Joins only what's actually there into readable lines.
function formatShippingAddress(json) {
  if (!json) return null
  let parsed
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }
  const a = parsed.address || {}
  const lines = [parsed.name, a.line1, a.line2, [a.city, a.state].filter(Boolean).join(', '), a.postal_code, a.country]
  return lines.filter(Boolean)
}

export default function StoreAdmin() {
  const [activeId, setActiveId] = useState(null)
  const [view, setView] = useState('products') // products | orders

  if (activeId) return <StoreProductEditor productId={activeId} onBack={() => setActiveId(null)} />

  return (
    <div>
      <div className="admin-editor-head">
        <h1 className="admin-page-title">JMS Store (Beta)</h1>
        <nav className="admin-tabs">
          <button
            className={`admin-tab ${view === 'products' ? 'active' : ''}`}
            onClick={() => setView('products')}
          >
            Products
          </button>
          <button className={`admin-tab ${view === 'orders' ? 'active' : ''}`} onClick={() => setView('orders')}>
            Orders
          </button>
          <button className={`admin-tab ${view === 'groups' ? 'active' : ''}`} onClick={() => setView('groups')}>
            Groups
          </button>
          <button className={`admin-tab ${view === 'shipping' ? 'active' : ''}`} onClick={() => setView('shipping')}>
            Shipping
          </button>
          <button className={`admin-tab ${view === 'settings' ? 'active' : ''}`} onClick={() => setView('settings')}>
            Settings
          </button>
        </nav>
      </div>

      {view === 'products' && <ProductList onSelect={setActiveId} />}
      {view === 'orders' && <OrderList />}
      {view === 'groups' && <GroupList />}
      {view === 'shipping' && <ShippingRateList />}
      {view === 'settings' && <StoreSettings />}
    </div>
  )
}

function centsToPounds(cents) {
  return (Number(cents || 0) / 100).toFixed(2)
}

function poundsToCents(pounds) {
  const n = Number(pounds)
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

function ShippingRateList() {
  const [rates, setRates] = useState(null)
  const [newTitle, setNewTitle] = useState('')
  const [newPrice, setNewPrice] = useState('')
  const [creating, setCreating] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [drafts, setDrafts] = useState({}) // { [id]: { title, price } }
  const [error, setError] = useState('')

  useEffect(() => {
    api.getAdminStoreShippingRates().then(setRates)
  }, [])

  if (!rates) return <div className="admin-muted">Loading shipping rates…</div>

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!newTitle.trim() || newPrice === '') return
    setError('')
    setCreating(true)
    try {
      const created = await api.createStoreShippingRate(newTitle.trim(), poundsToCents(newPrice))
      setRates((prev) => [...prev, created])
      setNewTitle('')
      setNewPrice('')
    } catch (err) {
      setError(err.message)
    } finally {
      setCreating(false)
    }
  }

  const handleSave = async (rate) => {
    const draft = drafts[rate.id]
    if (!draft) return
    const title = (draft.title ?? rate.title).trim()
    const priceCents = poundsToCents(draft.price ?? centsToPounds(rate.price_cents))
    if (!title) return
    setError('')
    setBusyId(rate.id)
    try {
      const updated = await api.updateStoreShippingRate(rate.id, { title, price_cents: priceCents })
      setRates((prev) => prev.map((r) => (r.id === rate.id ? updated : r)))
      setDrafts((d) => ({ ...d, [rate.id]: undefined }))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const toggleVisible = async (rate) => {
    setError('')
    setBusyId(rate.id)
    try {
      const updated = await api.updateStoreShippingRate(rate.id, { visible: rate.visible ? 0 : 1 })
      setRates((prev) => prev.map((r) => (r.id === rate.id ? updated : r)))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (rate) => {
    if (!window.confirm(`Delete "${rate.title}"?`)) return
    setError('')
    setBusyId(rate.id)
    try {
      await api.deleteStoreShippingRate(rate.id)
      setRates((prev) => prev.filter((r) => r.id !== rate.id))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="admin-card">
      <h2 className="admin-section-title">Shipping rates</h2>
      <p className="admin-muted" style={{ marginTop: -8 }}>
        Flat-rate tiers shown as a choice on Stripe's checkout page — these are plain placeholder prices to
        start, not real Royal Mail rates, since only you know actual package weight/size. Edit them anytime.
      </p>

      <form
        className="admin-new-project"
        onSubmit={handleCreate}
        style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
      >
        <input type="text" placeholder="Name…" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
        <input
          type="number"
          min="0"
          step="0.01"
          placeholder="£0.00"
          style={{ width: 100 }}
          value={newPrice}
          onChange={(e) => setNewPrice(e.target.value)}
        />
        <button
          className="admin-btn admin-btn-primary"
          type="submit"
          disabled={creating || !newTitle.trim() || newPrice === ''}
        >
          {creating ? 'Adding…' : '+ Add Rate'}
        </button>
      </form>

      {error && (
        <div className="admin-error" style={{ margin: '12px 0' }}>
          {error}
        </div>
      )}

      <div className="admin-project-list">
        {rates.map((rate) => {
          const draft = drafts[rate.id]
          const dirty = draft != null
          return (
            <div className={`admin-project-row ${rate.visible ? '' : 'is-hidden'}`} key={rate.id}>
              <input
                type="text"
                style={{ flex: 1 }}
                value={draft?.title ?? rate.title}
                onChange={(e) => setDrafts((d) => ({ ...d, [rate.id]: { ...d[rate.id], title: e.target.value } }))}
                disabled={busyId === rate.id}
              />
              <input
                type="number"
                min="0"
                step="0.01"
                style={{ width: 90 }}
                value={draft?.price ?? centsToPounds(rate.price_cents)}
                onChange={(e) => setDrafts((d) => ({ ...d, [rate.id]: { ...d[rate.id], price: e.target.value } }))}
                disabled={busyId === rate.id}
              />
              <div className="admin-project-row-controls">
                {dirty && (
                  <button
                    className="admin-btn admin-btn-primary admin-btn-small"
                    onClick={() => handleSave(rate)}
                    disabled={busyId === rate.id}
                  >
                    Save
                  </button>
                )}
                <button
                  className="admin-btn admin-btn-ghost admin-btn-small"
                  onClick={() => toggleVisible(rate)}
                  disabled={busyId === rate.id}
                >
                  {rate.visible ? 'Hide' : 'Show'}
                </button>
                <button
                  className="admin-btn admin-btn-ghost admin-btn-small admin-btn-danger"
                  onClick={() => handleDelete(rate)}
                  disabled={busyId === rate.id}
                >
                  Delete
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function GroupList() {
  const [groups, setGroups] = useState(null)
  const [newTitle, setNewTitle] = useState('')
  const [creating, setCreating] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [renameDrafts, setRenameDrafts] = useState({})
  const [error, setError] = useState('')

  useEffect(() => {
    api.getStoreGroups().then(setGroups)
  }, [])

  if (!groups) return <div className="admin-muted">Loading groups…</div>

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    setError('')
    setCreating(true)
    try {
      const created = await api.createStoreGroup(newTitle.trim())
      setGroups((prev) => [...prev, created])
      setNewTitle('')
    } catch (err) {
      setError(err.message)
    } finally {
      setCreating(false)
    }
  }

  const handleRename = async (group) => {
    const title = (renameDrafts[group.id] ?? group.title).trim()
    if (!title || title === group.title) return
    setError('')
    setBusyId(group.id)
    try {
      const updated = await api.updateStoreGroup(group.id, title)
      setGroups((prev) => prev.map((g) => (g.id === group.id ? updated : g)))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (group) => {
    if (!window.confirm(`Delete the "${group.title}" group? Products in it won't be deleted, just untagged.`)) return
    setError('')
    setBusyId(group.id)
    try {
      await api.deleteStoreGroup(group.id)
      setGroups((prev) => prev.filter((g) => g.id !== group.id))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="admin-card">
      <h2 className="admin-section-title">Browse groups</h2>
      <p className="admin-muted" style={{ marginTop: -8 }}>
        These show up as tabs on the store page ("All" is always there automatically). Tag products into them
        from each product's editor.
      </p>

      <form className="admin-new-project" onSubmit={handleCreate}>
        <input
          type="text"
          placeholder="New group name…"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <button className="admin-btn admin-btn-primary" type="submit" disabled={creating || !newTitle.trim()}>
          {creating ? 'Creating…' : '+ New Group'}
        </button>
      </form>

      {error && (
        <div className="admin-error" style={{ margin: '12px 0' }}>
          {error}
        </div>
      )}

      <div className="admin-project-list">
        {groups.map((group) => (
          <div className="admin-project-row" key={group.id}>
            <input
              type="text"
              style={{ flex: 1 }}
              value={renameDrafts[group.id] ?? group.title}
              onChange={(e) => setRenameDrafts((d) => ({ ...d, [group.id]: e.target.value }))}
              onBlur={() => handleRename(group)}
              disabled={busyId === group.id}
            />
            {group.auto_rule && (
              <span className="admin-muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                automatic — {group.auto_rule === 'in_stock' ? 'in stock' : 'out of stock'}
              </span>
            )}
            <div className="admin-project-row-controls">
              <button
                className="admin-btn admin-btn-ghost admin-btn-small admin-btn-danger"
                onClick={() => handleDelete(group)}
                disabled={busyId === group.id}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function StoreSettings() {
  const [intro, setIntro] = useState('')
  const [initialIntro, setInitialIntro] = useState('')
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api.getCopy().then((overrides) => {
      const value = overrides.store_intro || ''
      setIntro(value)
      setInitialIntro(value)
    })
  }, [])

  const dirty = intro !== initialIntro

  const handleSave = async () => {
    setSaving(true)
    setError('')
    setStatus('')
    try {
      await api.updateCopy({ store_intro: intro })
      setInitialIntro(intro)
      setStatus('Saved.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="admin-card">
      <h2 className="admin-section-title">Store copy</h2>
      <label className="admin-field">
        <span>Intro text (shown centered under the logo)</span>
        <textarea rows={3} value={intro} onChange={(e) => setIntro(e.target.value)} />
      </label>
      <div className="admin-save-row">
        <button className="admin-btn admin-btn-primary" onClick={handleSave} disabled={saving || !dirty}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        {status && <span className="admin-status-ok">{status}</span>}
        {error && <span className="admin-error">{error}</span>}
      </div>
    </div>
  )
}

function ProductList({ onSelect }) {
  const [products, setProducts] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')

  useEffect(() => {
    api.getAdminStoreProducts().then(setProducts)
  }, [])

  if (!products) return <div className="admin-muted">Loading products…</div>

  const toggleVisible = async (p) => {
    setError('')
    setBusyId(p.id)
    try {
      const updated = await api.updateAdminStoreProduct(p.id, { visible: p.visible ? 0 : 1 })
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, ...updated } : x)))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    setError('')
    setCreating(true)
    try {
      const created = await api.createAdminStoreProduct(newTitle.trim())
      setProducts((prev) => [...prev, created])
      setNewTitle('')
      onSelect(created.id)
    } catch (err) {
      setError(err.message)
    } finally {
      setCreating(false)
    }
  }

  const handleDelete = async (p) => {
    if (!window.confirm(`Delete "${p.title}"? This removes it and its photos permanently.`)) return
    setError('')
    setBusyId(p.id)
    try {
      await api.deleteAdminStoreProduct(p.id)
      setProducts((prev) => prev.filter((x) => x.id !== p.id))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <p className="admin-muted">
        {products.length} product{products.length === 1 ? '' : 's'}. Stock reduces automatically once an order is
        paid for, and items go "Sold Out" on the store page once it hits zero.
      </p>

      <form className="admin-new-project" onSubmit={handleCreate}>
        <input
          type="text"
          placeholder="New product title…"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <button className="admin-btn admin-btn-primary" type="submit" disabled={creating || !newTitle.trim()}>
          {creating ? 'Creating…' : '+ New Product'}
        </button>
      </form>

      {error && (
        <div className="admin-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div className="admin-project-list">
        {products.map((p) => (
          <div className={`admin-project-row ${p.visible ? '' : 'is-hidden'}`} key={p.id}>
            <button className="admin-project-row-main" onClick={() => onSelect(p.id)}>
              {p.showcase_image ? (
                <img src={p.showcase_image} alt="" />
              ) : (
                <div className="admin-project-row-placeholder">No image</div>
              )}
              <div>
                <div className="admin-project-card-client">
                  {formatPrice(p.price_cents)} · {p.stock_quantity <= 0 ? 'Sold out' : `${p.stock_quantity} in stock`}
                </div>
                <div className="admin-project-card-title">{p.title}</div>
              </div>
            </button>

            <div className="admin-project-row-controls">
              <button
                className="admin-btn admin-btn-ghost admin-btn-small"
                onClick={() => toggleVisible(p)}
                disabled={busyId === p.id}
              >
                {p.visible ? 'Hide' : 'Show'}
              </button>
              <button
                className="admin-btn admin-btn-ghost admin-btn-small admin-btn-danger"
                onClick={() => handleDelete(p)}
                disabled={busyId === p.id}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function OrderList() {
  const [orders, setOrders] = useState(null)
  const [emailConfigured, setEmailConfigured] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [rowMessages, setRowMessages] = useState({}) // { [orderId]: { type: 'ok'|'error', text } }
  const [openMessageId, setOpenMessageId] = useState(null)
  const [messageDrafts, setMessageDrafts] = useState({})

  useEffect(() => {
    api
      .getAdminStoreOrders()
      .then(setOrders)
      .catch((err) => setError(err.message))
    api
      .getAdminStoreEmailStatus()
      .then((s) => setEmailConfigured(s.configured))
      .catch(() => setEmailConfigured(false))
  }, [])

  if (error) return <div className="admin-error">{error}</div>
  if (!orders) return <div className="admin-muted">Loading orders…</div>
  if (orders.length === 0) return <p className="admin-muted">No orders yet.</p>

  const setRowMessage = (orderId, type, text) => {
    setRowMessages((prev) => ({ ...prev, [orderId]: { type, text } }))
  }

  const handleToggleFulfilled = async (order) => {
    setRowMessage(order.id, null, '')
    setBusyId(order.id)
    try {
      const updated = await api.setAdminStoreOrderFulfilled(order.id, order.status !== 'fulfilled')
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...updated } : o)))
    } catch (err) {
      setRowMessage(order.id, 'error', err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleNotifyShipped = async (order) => {
    setRowMessage(order.id, null, '')
    setBusyId(order.id)
    try {
      await api.notifyOrderShipped(order.id)
      setRowMessage(order.id, 'ok', 'Shipping email sent.')
    } catch (err) {
      setRowMessage(order.id, 'error', err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleSendMessage = async (order) => {
    const message = (messageDrafts[order.id] || '').trim()
    if (!message) return
    setRowMessage(order.id, null, '')
    setBusyId(order.id)
    try {
      await api.messageOrderCustomer(order.id, message)
      setRowMessage(order.id, 'ok', 'Message sent.')
      setMessageDrafts((d) => ({ ...d, [order.id]: '' }))
      setOpenMessageId(null)
    } catch (err) {
      setRowMessage(order.id, 'error', err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleRefund = async (order) => {
    if (!window.confirm(`Refund ${formatPrice(order.amount_total_cents)} to ${order.customer_email || 'this customer'}? This can't be undone here.`)) {
      return
    }
    setRowMessage(order.id, null, '')
    setBusyId(order.id)
    try {
      const updated = await api.refundAdminStoreOrder(order.id)
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...updated } : o)))
      setRowMessage(order.id, 'ok', 'Refunded.')
    } catch (err) {
      setRowMessage(order.id, 'error', err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="admin-card">
      {error && (
        <div className="admin-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}
      {!emailConfigured && (
        <p className="admin-muted" style={{ marginBottom: 16 }}>
          Order emails aren't set up yet — "Notify shipped" and "Message customer" will show an error until
          RESEND_API_KEY is added to .env.
        </p>
      )}
      {orders.map((o) => {
        const addressLines = formatShippingAddress(o.shipping_address)
        const canManage = o.status === 'paid' || o.status === 'fulfilled'
        const rowMsg = rowMessages[o.id]
        return (
          <div key={o.id} className="admin-order-row">
            <div className="admin-order-row-head">
              <span className={`admin-order-status admin-order-status-${o.status}`}>{o.status}</span>
              <span className="admin-order-row-name">{o.customer_name || o.customer_email || `Order #${o.id}`}</span>
              <span className="admin-order-row-total">{formatPrice(o.amount_total_cents)}</span>
              <span className="admin-order-row-time">{formatOrderTime(o.created_at)}</span>
            </div>
            {o.customer_email && <div className="admin-muted" style={{ fontSize: 13 }}>{o.customer_email}</div>}
            {addressLines && (
              <div className="admin-order-address">
                {addressLines.map((line, i) => (
                  <span key={i}>{line}</span>
                ))}
              </div>
            )}
            <div className="admin-order-row-items">
              {o.items.map((item) => (
                <span key={item.id} className="admin-order-row-item">
                  {item.quantity}× {item.title}
                </span>
              ))}
              {o.shipping_label && (
                <span className="admin-order-row-item">
                  Shipping: {o.shipping_label} ({formatPrice(o.shipping_cents || 0)})
                </span>
              )}
            </div>

            {canManage && (
              <div className="admin-order-actions">
                <button
                  type="button"
                  className={`admin-btn admin-btn-small ${o.status === 'fulfilled' ? 'admin-btn-ghost' : 'admin-btn-primary'}`}
                  onClick={() => handleToggleFulfilled(o)}
                  disabled={busyId === o.id}
                >
                  {o.status === 'fulfilled' ? 'Fulfilled ✓' : 'Mark fulfilled'}
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-ghost admin-btn-small"
                  onClick={() => handleNotifyShipped(o)}
                  disabled={busyId === o.id || !o.customer_email}
                  title={!o.customer_email ? 'No email on file for this order' : undefined}
                >
                  Notify shipped
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-ghost admin-btn-small"
                  onClick={() => setOpenMessageId(openMessageId === o.id ? null : o.id)}
                  disabled={busyId === o.id || !o.customer_email}
                  title={!o.customer_email ? 'No email on file for this order' : undefined}
                >
                  Message customer
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-ghost admin-btn-small admin-btn-danger"
                  onClick={() => handleRefund(o)}
                  disabled={busyId === o.id}
                >
                  Refund
                </button>
              </div>
            )}

            {openMessageId === o.id && (
              <div className="admin-order-message-box">
                <textarea
                  rows={3}
                  placeholder="Message to the customer…"
                  value={messageDrafts[o.id] || ''}
                  onChange={(e) => setMessageDrafts((d) => ({ ...d, [o.id]: e.target.value }))}
                />
                <button
                  type="button"
                  className="admin-btn admin-btn-primary admin-btn-small"
                  onClick={() => handleSendMessage(o)}
                  disabled={busyId === o.id || !(messageDrafts[o.id] || '').trim()}
                >
                  Send
                </button>
              </div>
            )}

            {rowMsg && (
              <p className={rowMsg.type === 'error' ? 'admin-error' : 'admin-status-ok'} style={{ margin: '8px 0 0' }}>
                {rowMsg.text}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
