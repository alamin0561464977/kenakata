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

export function normalizeCarouselSlides(slides) {
  return (Array.isArray(slides) ? slides : []).slice(0, 3).map((slide, index) => {
    const discountPercent = Number(slide.discountPercent) || 0;
    const category = slide.actionValue && slide.actionType === 'category'
      ? slide.actionValue
      : slide.category || '';
    const actionType = slide.actionType
      || (slide.dealsOnly ? 'deals' : category ? 'category' : 'shop');
    return {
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
