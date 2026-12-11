import { productDiscountPercent } from './api.js';

function reviewScore(product) {
  const rating = Number(product.rating) || 0;
  const reviews = Number(product.reviews) || 0;
  return rating * Math.log1p(reviews);
}

function popularityScore(product) {
  return Math.max(0, Number(product.sold) || Number(product.unitsSold) || 0);
}

export function rankFeaturedProducts(products, behavior = {}, limit = 12) {
  const available = products.filter((product) => Number(product.stock) > 0);
  if (!available.length) return [];

  const favoriteIds = new Set(behavior.favoriteIds || []);
  const viewedIds = new Set(behavior.viewedIds || []);
  const orderedIds = new Set(behavior.orderedIds || []);
  const searchTerms = (behavior.searchTerms || []).map((term) => term.trim().toLowerCase()).filter(Boolean);
  const personalized = favoriteIds.size + viewedIds.size + orderedIds.size + searchTerms.length > 0;

  if (personalized) {
    return [...available].sort((left, right) => {
      const score = (product) => {
        const id = String(product.id);
        const text = `${product.name} ${product.category} ${product.tag || ''}`.toLowerCase();
        const searchMatches = searchTerms.reduce((count, term) => count + (text.includes(term) ? 1 : 0), 0);
        return (favoriteIds.has(id) ? 100 : 0)
          + (searchMatches * 60)
          + (viewedIds.has(id) ? 45 : 0)
          + (orderedIds.has(id) ? 35 : 0)
          + (reviewScore(product) * 3)
          + (Math.min(20, popularityScore(product)) / 10)
          + (productDiscountPercent(product) / 10);
      };
      return score(right) - score(left) || String(left.name).localeCompare(String(right.name));
    }).slice(0, limit);
  }

  const rated = available.filter((product) => Number(product.rating) > 0 || Number(product.reviews) > 0);
  if (rated.length) {
    return [...rated].sort((left, right) => reviewScore(right) - reviewScore(left)
      || popularityScore(right) - popularityScore(left)).slice(0, limit);
  }

  const discounted = available.filter((product) => productDiscountPercent(product) > 0);
  const fallback = discounted.length ? discounted : available;
  return [...fallback].sort((left, right) => productDiscountPercent(right) - productDiscountPercent(left)
    || popularityScore(right) - popularityScore(left)).slice(0, limit);
}
