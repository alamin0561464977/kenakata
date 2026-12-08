import { canonicalCategoryName } from './categoryNames.js';

const CATEGORY_IMAGES = [
  'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1599623560574-39d485900c95?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?auto=format&fit=crop&w=900&q=85',
];

export function normalizeHomeCategories(categories) {
  return (Array.isArray(categories) ? categories : [])
    .map((item, index) => {
      const category = canonicalCategoryName(item.category).trim();
      return {
        category,
        title: String(item.title || category).trim(),
        image: String(item.image || ''),
        visible: item.visible !== false,
        order: Number.isInteger(item.order) && item.order >= 0 ? item.order : index,
      };
    })
    .filter((item) => item.category && item.title)
    .sort((left, right) => left.order - right.order || left.category.localeCompare(right.category));
}

export function mergeHomeCategories(savedCategories, productCategories) {
  const saved = normalizeHomeCategories(savedCategories);
  const known = new Set(saved.map((item) => item.category.toLowerCase()));
  const available = [...new Set((Array.isArray(productCategories) ? productCategories : [])
    .map(canonicalCategoryName)
    .map((category) => category.trim())
    .filter(Boolean))]
    .sort((left, right) => left.localeCompare(right));
  const additions = available
    .filter((category) => !known.has(category.toLowerCase()))
    .map((category, index) => ({
      category,
      title: category,
      image: CATEGORY_IMAGES[(saved.length + index) % CATEGORY_IMAGES.length],
      visible: true,
      order: saved.length + index,
    }));
  return [...saved, ...additions];
}
