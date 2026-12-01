export const products = [
  { id: 'p1', slug: 'everyday-carry-tote', name: 'Everyday Carry Tote', category: 'Lifestyle', price: 1290, oldPrice: 1690, rating: 4.9, reviews: 128, stock: 34, sold: 284, interest: '+18%', image: 'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=800&q=85', tag: 'Bestseller', color: 'Sand' },
  { id: 'p2', slug: 'ceramic-pour-over-set', name: 'Ceramic Pour-over Set', category: 'Home & Living', price: 2450, oldPrice: 2950, rating: 4.8, reviews: 86, stock: 12, sold: 192, interest: '+24%', image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=85', tag: 'Flash sale', saleEndsAt: Date.now() + 2 * 86400000 + 6 * 3600000, color: 'Warm white' },
  { id: 'p3', slug: 'linen-weekend-shirt', name: 'Linen Weekend Shirt', category: 'Fashion', price: 1890, oldPrice: null, rating: 4.7, reviews: 64, stock: 48, sold: 143, interest: '+12%', image: 'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=800&q=85', tag: 'New arrival', color: 'Olive' },
  { id: 'p4', slug: 'botanical-desk-lamp', name: 'Botanical Desk Lamp', category: 'Home & Living', price: 3200, oldPrice: 3800, rating: 4.9, reviews: 52, stock: 9, sold: 98, interest: '+31%', image: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=85', tag: 'Low stock', color: 'Forest' },
  { id: 'p5', slug: 'weekender-leather-wallet', name: 'Weekender Leather Wallet', category: 'Accessories', price: 1550, oldPrice: null, rating: 4.6, reviews: 91, stock: 27, sold: 176, interest: '+9%', image: 'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=800&q=85', tag: 'Made in BD', color: 'Cognac' },
  { id: 'p6', slug: 'rattan-table-tray', name: 'Rattan Table Tray', category: 'Home & Living', price: 980, oldPrice: 1250, rating: 4.8, reviews: 47, stock: 56, sold: 211, interest: '+15%', image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=800&q=85', tag: 'Popular', color: 'Natural' },
];

export const formatPrice = (amount) => `৳${Number(amount).toLocaleString('en-BD')}`;
export const salesData = [
  { day: 'Mon', sales: 32 }, { day: 'Tue', sales: 47 }, { day: 'Wed', sales: 40 },
  { day: 'Thu', sales: 64 }, { day: 'Fri', sales: 52 }, { day: 'Sat', sales: 78 }, { day: 'Sun', sales: 68 },
];
