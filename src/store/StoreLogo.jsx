import SelfDrawingLogo from '../components/SelfDrawingLogo'

export default function StoreLogo() {
  return (
    <div className="store-logo">
      <div className="store-logo-mark">
        <span className="sr-only">Joe.</span>
        <SelfDrawingLogo className="signature-svg" />
        <span className="store-logo-tag">Beta</span>
      </div>
      <span className="signature-rest">SellsStuff</span>
    </div>
  )
}
