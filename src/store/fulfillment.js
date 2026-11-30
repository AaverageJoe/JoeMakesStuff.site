// Short labels shown on the storefront for anything that isn't a normal
// shipped item — 'shippable' needs no badge, it's just the default.
export function fulfillmentLabel(fulfillmentType) {
  switch (fulfillmentType) {
    case 'digital':
      return 'Digital — no shipping'
    case 'collection':
      return 'Collection only'
    case 'courier':
      return 'Customer arranges courier'
    default:
      return null
  }
}
