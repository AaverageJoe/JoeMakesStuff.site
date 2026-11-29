export default function StoreGroupTabs({ groups, activeGroupId, onSelect }) {
  if (groups.length === 0) return null

  return (
    <div className="store-groups" role="tablist" aria-label="Browse by group">
      <button
        type="button"
        className={`store-group-tab ${activeGroupId === null ? 'active' : ''}`}
        onClick={() => onSelect(null)}
      >
        All
      </button>
      {groups.map((group) => (
        <button
          type="button"
          key={group.id}
          className={`store-group-tab ${activeGroupId === group.id ? 'active' : ''}`}
          onClick={() => onSelect(group.id)}
        >
          {group.title}
        </button>
      ))}
    </div>
  )
}
