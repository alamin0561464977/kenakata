const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function uniqueMedia(items) {
  const seen = new Set();
  return items.reduce((result, item) => {
    if (!item || !['image', 'video'].includes(item.type) || typeof item.url !== 'string' || !item.url.trim()) return result;
    const url = item.url.trim();
    const key = `${item.type}:${url}`;
    if (seen.has(key)) return result;
    seen.add(key);
    result.push({
      type: item.type,
      url,
      ...(typeof item.poster === 'string' && item.poster.trim() ? { poster: item.poster.trim() } : {}),
    });
    return result;
  }, []);
}

function normalizeMedia(input, existing, isCreate) {
  const mediaFields = ['images', 'media', 'videoUrl', 'image', 'imageUrl'];
  const existingImages = Array.isArray(existing.images) ? existing.images : [];
  const existingMedia = Array.isArray(existing.media) ? existing.media : [];
  const existingLegacyImage = existing.image || existing.imageUrl;
  if (!isCreate && !mediaFields.some((key) => has(input, key))
    && (existingImages.length || !existingLegacyImage)) return {};
  const legacyImage = has(input, 'image') ? input.image : input.imageUrl;
  let images;
  if (has(input, 'images')) {
    images = input.images;
  } else if (has(input, 'media')) {
    images = input.media.filter((item) => item.type === 'image').map((item) => item.url);
    if (!images.length) images = existingImages;
  } else if (has(input, 'image') || has(input, 'imageUrl')) {
    images = legacyImage ? [legacyImage] : [];
  } else {
    images = existingImages.length ? existingImages : existingLegacyImage ? [existingLegacyImage] : [];
  }

  const uniqueImages = [...new Set([
    ...images,
    ...(has(input, 'media') ? input.media.filter((item) => item.type === 'image').map((item) => item.url) : []),
  ].filter((url) => typeof url === 'string' && url.trim()).map((url) => url.trim()))];

  let media;
  if (has(input, 'media')) {
    media = [...input.media];
  } else if (has(input, 'images') || has(input, 'image') || has(input, 'imageUrl')) {
    media = [
      ...uniqueImages.map((url) => ({ type: 'image', url })),
      ...existingMedia.filter((item) => item.type === 'video'),
    ];
  } else {
    media = [...existingMedia];
  }

  uniqueImages.forEach((url) => {
    if (!media.some((item) => item.type === 'image' && item.url === url)) media.push({ type: 'image', url });
  });

  let videoUrl;
  if (has(input, 'videoUrl')) {
    videoUrl = typeof input.videoUrl === 'string' && input.videoUrl.trim() ? input.videoUrl.trim() : null;
  } else if (has(input, 'media')) {
    videoUrl = media.find((item) => item.type === 'video')?.url || null;
  } else {
    videoUrl = existing.videoUrl || media.find((item) => item.type === 'video')?.url || null;
  }

  if (videoUrl) {
    const videoIndex = media.findIndex((item) => item.type === 'video');
    const videoItem = { type: 'video', url: videoUrl, poster: uniqueImages[0] };
    if (videoIndex === -1) media.push(videoItem);
    else media[videoIndex] = { ...media[videoIndex], ...videoItem };
  } else if (has(input, 'videoUrl') || has(input, 'media')) {
    media = media.filter((item) => item.type !== 'video');
  } else if (existing.videoUrl) {
    media.push({ type: 'video', url: existing.videoUrl, poster: uniqueImages[0] });
  }

  const normalizedMedia = uniqueMedia(media).map((item) => (
    item.type === 'video' && !item.poster && uniqueImages[0]
      ? { ...item, poster: uniqueImages[0] }
      : item
  ));
  const normalizedImages = [...new Set([
    ...uniqueImages,
    ...normalizedMedia.filter((item) => item.type === 'image').map((item) => item.url),
  ])];

  return {
    images: normalizedImages,
    media: normalizedMedia,
    videoUrl: videoUrl || null,
  };
}

function normalizePricing(input, existing, isCreate) {
  const pricingFields = ['price', 'originalPrice', 'compareAtPrice', 'discountPercent'];
  if (!isCreate && !pricingFields.some((key) => has(input, key))) return {};

  const price = Number(has(input, 'price') ? input.price : existing.price);
  const originalProvided = has(input, 'originalPrice') || has(input, 'compareAtPrice');
  const explicitOriginal = has(input, 'originalPrice')
    ? input.originalPrice
    : has(input, 'compareAtPrice') ? input.compareAtPrice : existing.originalPrice ?? existing.compareAtPrice;
  const discountProvided = has(input, 'discountPercent');
  const requestedDiscount = Number(discountProvided ? input.discountPercent : existing.discountPercent);
  let originalPrice = Number(explicitOriginal);

  if (!originalProvided && discountProvided) {
    originalPrice = requestedDiscount > 0 && requestedDiscount < 100
      ? Math.round(price / (1 - requestedDiscount / 100))
      : NaN;
  } else if (!originalProvided && !Number.isFinite(originalPrice) && requestedDiscount > 0 && requestedDiscount < 100) {
    originalPrice = Math.round(price / (1 - requestedDiscount / 100));
  } else if (originalProvided && !explicitOriginal && discountProvided && requestedDiscount > 0 && requestedDiscount < 100) {
    originalPrice = Math.round(price / (1 - requestedDiscount / 100));
  }

  if (!Number.isFinite(price) || price < 1 || !Number.isFinite(originalPrice) || originalPrice <= price) {
    return isCreate ? {} : { originalPrice: null, compareAtPrice: null, discountPercent: null };
  }

  const discountPercent = Math.min(99, Math.max(0, Math.round((1 - price / originalPrice) * 100)));
  return { originalPrice, compareAtPrice: originalPrice, discountPercent };
}

export function normalizeProductForWrite(input, existing = {}, isCreate = false) {
  const updates = {};
  const fields = ['name', 'slug', 'description', 'category', 'attributes', 'price', 'stock', 'visible', 'flashSale'];
  fields.forEach((key) => {
    if (has(input, key)) updates[key] = input[key];
  });
  if (has(input, 'sourcing') || (has(input, 'price') && existing.sourcing)) {
    const sourcing = { ...(existing.sourcing || {}), ...(input.sourcing || {}) };
    const originalCost = Number(sourcing.originalCost || 0);
    const shippingCost = Number(sourcing.shippingCost || 0);
    const marketingCost = Number(sourcing.marketingCost || 0);
    const landedCost = originalCost + shippingCost + marketingCost;
    const price = Number(has(input, 'price') ? input.price : existing.price);
    updates.sourcing = {
      supplierLocation: sourcing.supplierLocation || '',
      supplierContact: sourcing.supplierContact || '',
      originalCost,
      shippingCost,
      marketingCost,
      landedCost,
      margin: price > 0 ? Math.round(((price - landedCost) / price) * 10000) / 100 : 0,
    };
  }
  Object.assign(updates, normalizeMedia(input, existing, isCreate));
  Object.assign(updates, normalizePricing(input, existing, isCreate));
  return updates;
}

