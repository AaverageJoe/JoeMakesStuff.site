import StoreLogo from '../store/StoreLogo'
import { Link } from '../router'
import '../store/store.css'

export default function StoreSuccessPage() {
  return (
    <section id="storebeta">
      <div className="container store-container store-success">
        <StoreLogo />
        <h1 className="store-success-heading">Thanks for your order!</h1>
        <p>
          Your payment went through and a receipt is on its way to your inbox. Joe will get your order packed up
          and posted out soon.
        </p>
        <Link to="/storebeta" className="btn btn-primary">
          Back to the store
        </Link>
      </div>
    </section>
  )
}
