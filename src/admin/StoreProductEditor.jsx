import { useEffect, useRef, useState } from 'react'
import { api } from '../api'

const FULFILLMENT_OPTIONS = [
  { value: 'shippable', label: 'Shippable — postage added to the price' },
  { value: 'digital', label: 'Digital good — no postage, no address' },
  { value: 'collection', label: 'Collection only — no postage, no address' },
  { value: 'courier', label: "Customer arranges courier — no postage, address still collected" },
]

function centsToPounds(cents) {
  return (Number(cents || 0) / 100).toFixed(2)
}

function poundsToCents(pounds) {
  const n = Number(pounds)
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

export default function StoreProductEditor({ productId, onBack }) {
  const [product, setProduct] = useState(null)
  const [form, setForm] = useState(null)
  const [priceInput, setPriceInput] = useState('0.00')
  const [salePriceInput, setSalePriceInput] = useState('') // '' = no discount
  const [postageInput, setPostageInput] = useState('0.00')
  const [groups, setGroups] = useState([])
  const [groupIds, setGroupIds] = useState([])
  const [initialGroupIds, setInitialGroupIds] = useState([])
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api.getAdminStoreProduct(productId).then((p) => {
      setProduct(p)
      setForm(p)
      setPriceInput(centsToPounds(p.price_cents))
      setSalePriceInput(p.sale_price_cents != null ? centsToPounds(p.sale_price_cents) : '')
      setPostageInput(centsToPounds(p.postage_cents))
      setGroupIds(p.groupIds || [])
      setInitialGroupIds(p.groupIds || [])
    })
    api.getStoreGroups().then(setGroups)
  }, [productId])

  if (!form) return <div className="admin-muted">Loading…</div>

  const handleChange = (key, value) => setForm((f) => ({ ...f, [key]: value }))

  const toggleGroup = (groupId) => {
    setGroupIds((prev) => (prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]))
  }

  const currentSaleCents = salePriceInput === '' ? null : poundsToCents(salePriceInput)
  const savedSaleCents = product.sale_price_cents ?? null
  const groupsChanged = JSON.stringify([...groupIds].sort()) !== JSON.stringify([...initialGroupIds].sort())

  const dirty =
    form.title !== product.title ||
    form.description !== product.description ||
    poundsToCents(priceInput) !== product.price_cents ||
    currentSaleCents !== savedSaleCents ||
    poundsToCents(postageInput) !== product.postage_cents ||
    form.fulfillment_type !== product.fulfillment_type ||
    Number(form.stock_quantity) !== product.stock_quantity ||
    !!form.visible !== !!product.visible ||
    groupsChanged

  const handleSave = async () => {
    setSaving(true)
    setError('')
    setStatus('')
    try {
      const changed = {}
      if (form.title !== product.title) changed.title = form.title
      if (form.description !== product.description) changed.description = form.description
      if (poundsToCents(priceInput) !== product.price_cents) changed.price_cents = poundsToCents(priceInput)
      if (currentSaleCents !== savedSaleCents) changed.sale_price_cents = currentSaleCents
      if (poundsToCents(postageInput) !== product.postage_cents) changed.postage_cents = poundsToCents(postageInput)
      if (form.fulfillment_type !== product.fulfillment_type) changed.fulfillment_type = form.fulfillment_type
      if (Number(form.stock_quantity) !== product.stock_quantity) changed.stock_quantity = Number(form.stock_quantity)
      if (!!form.visible !== !!product.visible) changed.visible = form.visible ? 1 : 0

      let updated = product
      if (Object.keys(changed).length > 0) {
        updated = await api.updateAdminStoreProduct(productId, changed)
      }
      if (groupsChanged) {
        await api.setStoreProductGroups(productId, groupIds)
        setInitialGroupIds(groupIds)
      }

      setProduct({ ...updated, groupIds })
      setForm({ ...updated, groupIds })
      setPriceInput(centsToPounds(updated.price_cents))
      setSalePriceInput(updated.sale_price_cents != null ? centsToPounds(updated.sale_price_cents) : '')
      setPostageInput(centsToPounds(updated.postage_cents))
      setStatus('Saved.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleUpload = async (file) => {
    setError('')
    try {
      const { url } = await api.uploadStoreProductImage(productId, file)
      setProduct((p) => ({ ...p, showcase_image: url }))
      setForm((f) => ({ ...f, showcase_image: url }))
      setStatus('Updated photo.')
    } catch (err) {
      setError(err.message)
    }
  }

  const handleAddGalleryImage = async (file) => {
    setError('')
    try {
      const item = await api.addStoreProductGalleryImage(productId, file)
      setProduct((p) => ({ ...p, gallery: [...(p.gallery || []), item] }))
      setForm((f) => ({ ...f, gallery: [...(f.gallery || []), item] }))
    } catch (err) {
      setError(err.message)
    }
  }

  const handleDeleteGalleryImage = async (id) => {
    setError('')
    try {
      await api.deleteStoreProductGalleryImage(productId, id)
      setProduct((p) => ({ ...p, gallery: p.gallery.filter((g) => g.id !== id) }))
      setForm((f) => ({ ...f, gallery: f.gallery.filter((g) => g.id !== id) }))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div>
      <button className="admin-btn admin-btn-ghost admin-back" onClick={onBack}>
        ← All products
      </button>

      <div className="admin-editor-head">
        <h1 className="admin-page-title">{product.title}</h1>
        <a className="admin-btn admin-btn-ghost" href="/storebeta" target="_blank" rel="noreferrer">
          View store
        </a>
      </div>

      <div className="admin-editor-grid">
        <div className="admin-card">
          <h2 className="admin-section-title">Details</h2>

          <label className="admin-field">
            <span>Title</span>
            <input type="text" value={form.title || ''} onChange={(e) => handleChange('title', e.target.value)} />
          </label>

          <label className="admin-field">
            <span>Description</span>
            <textarea
              rows={4}
              value={form.description || ''}
              onChange={(e) => handleChange('description', e.target.value)}
            />
          </label>

          <label className="admin-field">
            <span>Price (£)</span>
            <input type="number" min="0" step="0.01" value={priceInput} onChange={(e) => setPriceInput(e.target.value)} />
          </label>

          <label className="admin-field">
            <span>Sale price (£) — leave blank for no discount</span>
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="No discount"
              value={salePriceInput}
              onChange={(e) => setSalePriceInput(e.target.value)}
            />
          </label>

          <label className="admin-field">
            <span>Fulfillment</span>
            <select value={form.fulfillment_type} onChange={(e) => handleChange('fulfillment_type', e.target.value)}>
              {FULFILLMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {form.fulfillment_type === 'shippable' && (
            <label className="admin-field">
              <span>Postage (£) — added straight into the price shown everywhere</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={postageInput}
                onChange={(e) => setPostageInput(e.target.value)}
              />
            </label>
          )}

          <label className="admin-field">
            <span>Stock quantity</span>
            <input
              type="number"
              min="0"
              step="1"
              value={form.stock_quantity ?? 0}
              onChange={(e) => handleChange('stock_quantity', e.target.value)}
            />
          </label>

          <label className="admin-field admin-checkbox-field">
            <input
              type="checkbox"
              checked={!!form.visible}
              onChange={(e) => handleChange('visible', e.target.checked)}
            />
            <span>Visible on the store page</span>
          </label>

          {groups.some((g) => !g.auto_rule) && (
            <div className="admin-field">
              <span>Groups</span>
              <p className="admin-muted" style={{ margin: '0 0 8px' }}>
                "Available"/"Out of Stock" aren't listed here — they're set automatically from stock quantity.
              </p>
              <div className="admin-checkbox-list">
                {groups
                  .filter((g) => !g.auto_rule)
                  .map((group) => (
                    <label className="admin-checkbox-field" key={group.id}>
                      <input
                        type="checkbox"
                        checked={groupIds.includes(group.id)}
                        onChange={() => toggleGroup(group.id)}
                      />
                      <span>{group.title}</span>
                    </label>
                  ))}
              </div>
            </div>
          )}

          <div className="admin-save-row">
            <button className="admin-btn admin-btn-primary" onClick={handleSave} disabled={saving || !dirty}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {status && <span className="admin-status-ok">{status}</span>}
            {error && <span className="admin-error">{error}</span>}
          </div>
        </div>

        <div>
          <div className="admin-card" style={{ marginBottom: 24 }}>
            <h2 className="admin-section-title">Main photo</h2>
            <ShowcaseSlot value={form.showcase_image} onUpload={handleUpload} />
          </div>

          <div className="admin-card">
            <h2 className="admin-section-title">Gallery ({(form.gallery || []).length})</h2>
            <GalleryGrid items={form.gallery || []} onAdd={handleAddGalleryImage} onDelete={handleDeleteGalleryImage} />
          </div>
        </div>
      </div>
    </div>
  )
}

function ShowcaseSlot({ value, onUpload }) {
  const inputRef = useRef(null)
  const [uploading, setUploading] = useState(false)

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      await onUpload(file)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  return (
    <div className="admin-image-slot">
      <div className="admin-image-preview">
        {value ? <img src={value} alt="" /> : <span className="admin-muted">Empty</span>}
      </div>
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={handleFile} />
      <button
        className="admin-btn admin-btn-ghost admin-btn-small"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        type="button"
      >
        {uploading ? 'Uploading…' : value ? 'Replace' : 'Upload'}
      </button>
    </div>
  )
}

function GalleryGrid({ items, onAdd, onDelete }) {
  const inputRef = useRef(null)
  const [uploading, setUploading] = useState(false)

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      await onAdd(file)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  return (
    <div className="admin-gallery-grid">
      {items.map((item) => (
        <div className="admin-gallery-item" key={item.id}>
          <img src={item.url} alt="" />
          <button className="admin-gallery-delete" onClick={() => onDelete(item.id)} aria-label="Delete image" type="button">
            ✕
          </button>
        </div>
      ))}

      <button className="admin-gallery-add" onClick={() => inputRef.current?.click()} disabled={uploading} type="button">
        {uploading ? '…' : '+ Add'}
      </button>
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={handleFile} />
    </div>
  )
}
