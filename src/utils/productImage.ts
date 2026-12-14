import { Product } from '../types';

// Picks the photo that should represent a cart line/order item everywhere
export function getLineImage(product: Product, selectedImage?: string | null, selectedColor?: string | null): string {
  return selectedImage || (selectedColor && product.colorImages?.[selectedColor]) || product.images[0];
}

// The image to show for this product on cards/listings
export function getProductThumbnail(product: Product): string | undefined {
  return product.thumbnailImages?.find((url) => product.images.includes(url)) ?? product.images[0];
}
