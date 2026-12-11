import { Product } from '../types';

// Picks the photo that should represent a cart line/order item everywhere (cart, checkout, the
// saved order) instead of always falling back to the product's first image, in priority order:
// 1. `selectedImage` - the exact photo the customer was looking at when they added it (the only
//    option for a product with no color variants, e.g. several plain photos of different cap
//    styles with nothing to hang the choice on otherwise).
// 2. `colorImages[selectedColor]` - for a proper color variant, its designated photo.
// 3. The product's first image, when neither of the above applies.
export function getLineImage(product: Product, selectedImage?: string | null, selectedColor?: string | null): string {
  return selectedImage || (selectedColor && product.colorImages?.[selectedColor]) || product.images[0];
}

// The image to show for this product on cards/listings: the admin's first chosen thumbnail if
// any are set, otherwise the first gallery image - every card/listing call site should resolve
// through this instead of reaching for images[0] directly. thumbnailImages can also hold a starred
// VIDEO (it opens the product detail screen on it instead of a photo) - a card can only ever show
// a still image, so a video entry is skipped here in favor of the next real image, or images[0].
export function getProductThumbnail(product: Product): string | undefined {
  return product.thumbnailImages?.find((url) => product.images.includes(url)) ?? product.images[0];
}
