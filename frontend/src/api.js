import axios from 'axios';

export function normalizeApiBaseUrl(value) {
  const base = (typeof value === 'string' ? value.trim() : '').replace(/\/+$/, '');
  if (!base || base === '/api') return '/api';
  return base.endsWith('/api') ? base : `${base}/api`;
}

const API_ROOT = normalizeApiBaseUrl(import.meta.env?.VITE_API_BASE_URL);
export const PRODUCT_BATCH_SIZE = 30;

export const apiClient = axios.create({
  baseURL: API_ROOT,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
});

export const DEFAULT_CAROUSEL_SLIDES = [
  {
    id: 'bangladesh-local',
    image: 'https://images.unsplash.com/photo-1452860606245-08befc0ff44b?auto=format&fit=crop&w=1800&q=85',
    badge: 'বাংলাদেশি প্ল্যাটফর্ম',
    title: 'বাংলাদেশের কেনাকাটা, বাংলাদেশেরই শক্তি',
    description: 'বাজারম্যাক্স একটি বাংলাদেশি প্ল্যাটফর্ম। এখানে কেনাকাটা করলে দেশের অর্থ দেশেই থাকে, এগিয়ে যায় স্থানীয় উদ্যোগ।',
    showOverlay: true,
    showButton: true,
    showBadge: true,
    active: true,
    ctaLabel: 'দেশি কেনাকাটা শুরু করুন',
    actionType: 'shop',
    actionValue: '',
    highlightText: 'দেশের টাকা দেশেই',
    discountPercent: 0,
    dealsOnly: false,
    category: '',
  },
  {
    id: 'trusted-quality',
    image: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=1800&q=85',
    badge: 'বিশ্বস্ত মান, নিশ্চিন্ত কেনাকাটা',
    title: 'ভালো পছন্দে ভরসা থাকুক',
    description: 'বাছাই করা পণ্য, যত্নশীল সেবা—দেশের বিশ্বস্ত ব্যবসা ও উদ্যোক্তাদের পাশে থাকুন।',
    showOverlay: true,
    showButton: true,
    showBadge: true,
    active: true,
    ctaLabel: 'পছন্দের পণ্য দেখুন',
    actionType: 'shop',
    actionValue: '',
    highlightText: 'স্থানীয় উদ্যোগের পাশে',
    discountPercent: 0,
    dealsOnly: false,
    category: '',
  },
];

export function carouselSlidesFromApi(value) {
  const slides = Array.isArray(value) ? value : value?.slides;
  if (!Array.isArray(slides)) return DEFAULT_CAROUSEL_SLIDES;
  return slides.map((slide, index) => {
    const discountPercent = Number(slide.discountPercent) || 0;
    const category = slide.actionValue && slide.actionType === 'category'
      ? slide.actionValue
      : slide.category || '';
    const actionType = slide.actionType
      || (slide.dealsOnly ? 'deals' : category ? 'category' : 'shop');
    return {
      ...DEFAULT_CAROUSEL_SLIDES[index % DEFAULT_CAROUSEL_SLIDES.length],
      ...slide,
      id: String(slide.id || `slide-${index + 1}`),
      image: slide.image || slide.imageUrl || '',
      badge: slide.badge || '',
      title: slide.title || '',
      description: slide.description || '',
      showOverlay: slide.showOverlay !== false,
      showButton: slide.showButton !== false,
      showBadge: slide.showBadge !== false,
      active: slide.active !== false,
      ctaLabel: slide.ctaLabel || (slide.dealsOnly ? 'Shop the deals' : 'Explore collection'),
      actionType,
      actionValue: slide.actionValue || (actionType === 'category' ? category : ''),
      highlightText: slide.highlightText || (discountPercent ? `${discountPercent}% OFF` : ''),
      discountPercent,
      dealsOnly: slide.dealsOnly === true || actionType === 'deals',
      category,
    };
  });
}

export function productPageFromApi(payload, requestedPage = 1) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const totalValue = Number(payload?.total);
  const pagesValue = Number(payload?.pages);
  const hasServerPagination = Number.isFinite(totalValue) && totalValue >= 0
    && Number.isFinite(pagesValue) && pagesValue >= 0;
  const total = hasServerPagination ? totalValue : items.length;
  const page = hasServerPagination ? Number(payload.page) || requestedPage : requestedPage;
  const pages = hasServerPagination ? pagesValue : Math.ceil(total / PRODUCT_BATCH_SIZE);
  const pageItems = hasServerPagination
    ? items
    : items.slice((requestedPage - 1) * PRODUCT_BATCH_SIZE, requestedPage * PRODUCT_BATCH_SIZE);

  return { items: pageItems, page, pages, total };
}

export async function apiRequest(path, { token, ...options } = {}) {
  const { body, method = 'GET', ...requestOptions } = options;
  const headers = { ...requestOptions.headers };
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const response = await apiClient.request({
      url: path,
      method,
      data: body,
      headers,
      ...requestOptions,
    });
    return response.data;
  } catch (error) {
    const message = error.response?.data?.error || (error.response
      ? `Request failed (${error.response.status}).`
      : error.message || 'Network request failed.');
    throw Object.assign(new Error(message), {
      code: error.code,
      response: error.response,
      cause: error,
    });
  }
}

export async function apiRequestWithRetry(path, options = {}, attempts = 3) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await apiRequest(path, options);
    } catch (error) {
      const status = error.response?.status;
      const retryable = !status || status === 429 || status >= 500;
      if (!retryable || attempt === attempts || error.code === 'ERR_CANCELED') throw error;
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
  throw new Error('Request attempts were exhausted.');
}

export function productMediaFrom(product = {}) {
  const imageUrls = [
    ...(Array.isArray(product.images) ? product.images : []),
    product.image,
    product.imageUrl,
  ].filter((url) => typeof url === 'string' && url.trim());
  const media = [];
  const seen = new Set();
  const addMedia = (item) => {
    if (!item || !['image', 'video'].includes(item.type) || typeof item.url !== 'string' || !item.url.trim()) return;
    const url = item.url.trim();
    if (/^[a-z][a-z\d+.-]*:/i.test(url) && !/^(https?:|blob:)/i.test(url)) return;
    const key = `${item.type}:${url}`;
    if (seen.has(key)) return;
    seen.add(key);
    media.push({
      type: item.type,
      url,
      ...(typeof item.poster === 'string' && item.poster.trim() ? { poster: item.poster.trim() } : {}),
    });
  };

  if (Array.isArray(product.media)) product.media.forEach(addMedia);
  imageUrls.forEach((url) => addMedia({ type: 'image', url }));
  if (typeof product.videoUrl === 'string' && product.videoUrl.trim()) {
    addMedia({ type: 'video', url: product.videoUrl, poster: imageUrls[0] });
  }
  return media;
}

export function productDiscountPercent(product = {}) {
  const explicit = Number(product.discountPercent);
  if (Number.isFinite(explicit) && explicit > 0) return Math.min(99, Math.round(explicit));
  const price = Number(product.price);
  const originalPrice = Number(product.originalPrice || product.oldPrice || product.compareAtPrice);
  if (!Number.isFinite(price) || !Number.isFinite(originalPrice) || originalPrice <= price || price < 0) return 0;
  return Math.min(99, Math.round((1 - price / originalPrice) * 100));
}

export function productFromApi(product) {
  const media = productMediaFrom(product);
  const images = media.filter((item) => item.type === 'image').map((item) => item.url);
  const image = images[0] || '';
  const now = Date.now();
  const sale = product.flashSale;
  const saleActive = Boolean(sale?.active && sale.price < product.price
    && new Date(sale.startsAt).getTime() <= now && new Date(sale.endsAt).getTime() > now);
  const price = Number(saleActive ? sale.price : product.price);
  let originalPrice = Number(saleActive
    ? product.price
    : product.originalPrice || product.compareAtPrice || product.oldPrice || 0) || null;
  const explicitDiscount = Number(product.discountPercent);
  if ((!originalPrice || originalPrice <= price) && Number.isFinite(explicitDiscount) && explicitDiscount > 0 && price > 0) {
    originalPrice = Math.round(price / (1 - Math.min(99, explicitDiscount) / 100));
  }
  const discountPercent = productDiscountPercent({
    price,
    originalPrice,
    discountPercent: product.discountPercent,
  });
  const videoUrl = product.videoUrl || media.find((item) => item.type === 'video')?.url || null;
  return {
    ...product,
    id: product._id || product.id,
    image,
    images,
    media,
    videoUrl,
    originalPrice,
    compareAtPrice: originalPrice,
    oldPrice: originalPrice && originalPrice > price ? originalPrice : null,
    discountPercent,
    price,
    tag: saleActive ? 'Flash sale' : product.tag || 'Thoughtful find',
    saleEndsAt: saleActive ? new Date(sale.endsAt).getTime() : undefined,
    rating: product.rating || 0,
    reviews: product.reviewCount || 0,
    sold: product.unitsSold || 0,
    interest: product.interest || '—',
    color: product.color || 'Made with care',
  };
}
