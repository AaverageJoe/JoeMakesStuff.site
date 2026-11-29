import { useSettings } from '../settings'

export default function StoreLogo() {
  const { settings } = useSettings()

  return (
    <div className="store-logo">
      {settings.favicon_url ? (
        <img className="store-logo-img" src={settings.favicon_url} alt="Joe.MakesStuff" />
      ) : (
        <div className="store-logo-img store-logo-fallback">JMS</div>
      )}
      <span className="store-logo-tag">Beta</span>
    </div>
  )
}
