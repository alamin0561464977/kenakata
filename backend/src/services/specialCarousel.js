export const DEFAULT_SPECIAL_CAROUSEL_SETTINGS = Object.freeze({
  enabled: true,
  title: 'Special for You',
  itemCount: 10,
  slideDelay: 2000,
  animationSpeed: 450,
});

export function normalizeSpecialCarouselSettings(value = {}) {
  const boundedInteger = (input, fallback, minimum, maximum) => {
    const number = Number(input);
    return Number.isFinite(number)
      ? Math.min(maximum, Math.max(minimum, Math.round(number)))
      : fallback;
  };
  const title = typeof value.title === 'string' ? value.title.trim().slice(0, 60) : '';
  return {
    enabled: value.enabled !== false,
    title: title || DEFAULT_SPECIAL_CAROUSEL_SETTINGS.title,
    itemCount: boundedInteger(value.itemCount, DEFAULT_SPECIAL_CAROUSEL_SETTINGS.itemCount, 2, 25),
    slideDelay: boundedInteger(value.slideDelay, DEFAULT_SPECIAL_CAROUSEL_SETTINGS.slideDelay, 1000, 15000),
    animationSpeed: boundedInteger(value.animationSpeed, DEFAULT_SPECIAL_CAROUSEL_SETTINGS.animationSpeed, 150, 2000),
  };
}

export function calculateSpecialCarouselPricing(product, discountPercent) {
  const originalPrice = Number(product.originalPrice) > Number(product.price)
    ? Number(product.originalPrice)
    : Number(product.price);
  if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 99) {
    throw new RangeError('Discount must be a whole number between 0 and 99.');
  }
  if (discountPercent === 0) {
    return { price: originalPrice, originalPrice: null, compareAtPrice: null, discountPercent: 0 };
  }
  const price = Math.round(originalPrice * (100 - discountPercent) / 100);
  if (price < 1 || price >= originalPrice) {
    throw new RangeError('The selected discount is too small for this product price.');
  }
  return {
    price,
    originalPrice,
    compareAtPrice: originalPrice,
    discountPercent: Math.round((1 - price / originalPrice) * 100),
  };
}

export function isSpecialCarouselFlashSaleActive(flashSale, now = new Date()) {
  return Boolean(flashSale?.active
    && Number(flashSale.price) > 0
    && new Date(flashSale.startsAt).getTime() <= now.getTime()
    && new Date(flashSale.endsAt).getTime() > now.getTime());
}
