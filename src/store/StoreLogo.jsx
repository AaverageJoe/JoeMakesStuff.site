import SelfDrawingLogo from '../components/SelfDrawingLogo'

export default function StoreLogo() {
  return (
    <div className="store-logo">
      <span className="sr-only">Joe.</span>
      <SelfDrawingLogo className="signature-svg" />
      <span className="signature-rest">SellsStuff</span>
      <span className="store-logo-tag">Beta</span>
    </div>
  )
}
