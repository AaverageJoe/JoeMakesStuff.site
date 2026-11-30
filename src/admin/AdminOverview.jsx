import { useEffect, useState } from 'react'
import { api } from '../api'

function formatNumber(n) {
  return (n ?? 0).toLocaleString('en-GB')
}

function formatBytes(bytes) {
  if (!bytes) return '0 MB'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let val = bytes
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024
    i++
  }
  return `${val.toFixed(val >= 10 || i === 0 ? 0 : 1)} ${units[i]}`
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  if (days > 0) return `${days}d ${hours}h ${mins}m`
  if (hours > 0) return `${hours}h ${mins}m`
  return `${mins}m`
}

export default function AdminOverview({ onGoToStore }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .getAdminOverview()
      .then(setData)
      .catch((err) => setError(err.message))
  }, [])

  if (error) return <div className="admin-error">{error}</div>
  if (!data) return <div className="admin-muted">Loading…</div>

  const actions = []
  if (data.store.ordersToFulfill > 0) {
    actions.push({
      key: 'orders',
      text: `${data.store.ordersToFulfill} order${data.store.ordersToFulfill === 1 ? '' : 's'} waiting to be fulfilled`,
    })
  }
  if (data.store.outOfStockCount > 0) {
    actions.push({
      key: 'stock',
      text: `${data.store.outOfStockCount} product${data.store.outOfStockCount === 1 ? '' : 's'} out of stock`,
    })
  }
  if (data.store.unreadContactMessages > 0) {
    actions.push({
      key: 'messages',
      text: `${data.store.unreadContactMessages} unread contact message${data.store.unreadContactMessages === 1 ? '' : 's'}`,
    })
  }

  return (
    <div>
      <h1 className="admin-page-title">Overview</h1>

      {actions.length > 0 ? (
        <div className="admin-card" style={{ marginBottom: 20 }}>
          <h2 className="admin-section-title">Needs attention</h2>
          <div className="admin-overview-actions">
            {actions.map((a) => (
              <button key={a.key} type="button" className="admin-overview-action" onClick={onGoToStore}>
                {a.text}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="admin-muted" style={{ marginBottom: 20 }}>
          Nothing needs your attention right now.
        </p>
      )}

      <div className="admin-overview-grid">
        <div className="admin-card admin-overview-tile">
          <div className="admin-overview-tile-label">Site status</div>
          <div className={`admin-overview-tile-value ${data.health.online ? 'ok' : 'fail'}`}>
            {data.health.online ? 'Online' : 'Offline'}
          </div>
        </div>
        <div className="admin-card admin-overview-tile">
          <div className="admin-overview-tile-label">Total visitors</div>
          <div className="admin-overview-tile-value">{formatNumber(data.uniqueVisitors)}</div>
        </div>
        <div className="admin-card admin-overview-tile">
          <div className="admin-overview-tile-label">Visits today</div>
          <div className="admin-overview-tile-value">{formatNumber(data.todayViews)}</div>
        </div>
        <div className="admin-card admin-overview-tile">
          <div className="admin-overview-tile-label">Total page views</div>
          <div className="admin-overview-tile-value">{formatNumber(data.totalPageViews)}</div>
        </div>
        <div className="admin-card admin-overview-tile">
          <div className="admin-overview-tile-label">Server uptime</div>
          <div className="admin-overview-tile-value">{formatUptime(data.uptimeSeconds)}</div>
        </div>
        <div className="admin-card admin-overview-tile">
          <div className="admin-overview-tile-label">Site storage</div>
          <div className="admin-overview-tile-value">{formatBytes(data.storageBytes)}</div>
        </div>
        <div className="admin-card admin-overview-tile">
          <div className="admin-overview-tile-label">CPU load</div>
          <div className="admin-overview-tile-value">
            {data.performance?.loadAvg ? data.performance.loadAvg[0].toFixed(2) : '—'}
          </div>
        </div>
        <div className="admin-card admin-overview-tile">
          <div className="admin-overview-tile-label">Memory used</div>
          <div className="admin-overview-tile-value">
            {data.performance?.memUsedPercent != null ? `${data.performance.memUsedPercent}%` : '—'}
          </div>
        </div>
        <div className="admin-card admin-overview-tile">
          <div className="admin-overview-tile-label">Site load speed</div>
          <div className="admin-overview-tile-value">
            {data.performance?.avgResponseMs != null ? `${data.performance.avgResponseMs} ms` : '—'}
          </div>
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: 20 }}>
        <h2 className="admin-section-title">System checks</h2>
        <div className="admin-overview-checks">
          {data.health.checks.map((c) => (
            <div key={c.name} className={`admin-overview-check ${c.ok ? 'ok' : 'fail'}`}>
              <span className="admin-overview-check-icon">{c.ok ? '✓' : '✕'}</span>
              <span className="admin-overview-check-name">{c.name}</span>
              <span className="admin-muted">{c.detail}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: 20 }}>
        <h2 className="admin-section-title">Backup</h2>
        <p className="admin-muted" style={{ marginTop: -8 }}>
          Downloads the database and all uploaded photos/videos as one .tar.gz file — not your admin
          password or session secret, just the actual site content. Current site storage:{' '}
          {formatBytes(data.storageBytes)}, so this may take a minute depending on your connection.
        </p>
        <a className="admin-btn admin-btn-primary" href="/api/admin/backup">
          MasterBackup
        </a>
      </div>
    </div>
  )
}
