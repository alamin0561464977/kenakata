const canonicalNames = new Map([
  ['electronics', 'Electronics'],
  ['electronic', 'Electronics'],
  ['cosmetics', 'Cosmetics'],
  ['beauty', 'Beauty'],
  ['toys', 'Toys'],
  ['toy', 'Toys'],
]);

const queryAliases = new Map([
  ['electronics', ['electronics', 'electronic']],
  ['toys', ['toys', 'toy']],
]);

export function canonicalCategoryName(value) {
  const category = String(value || '').trim();
  return canonicalNames.get(category.toLowerCase()) || category;
}

export function categoryQueryValues(value) {
  const category = canonicalCategoryName(value);
  const aliases = queryAliases.get(category.toLowerCase());
  return aliases ? [...new Set([category, ...aliases])] : [category];
}
