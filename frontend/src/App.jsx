import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Cpu,
  ChevronUp, CircleHelp, Heart, ImagePlus, KeyRound, LayoutDashboard, Leaf, LockKeyhole, Mail, MapPin, Menu, Minus, Moon, Package, Pencil, Phone, Plus, Search,
  ShieldCheck, ShoppingBag, SlidersHorizontal, Sparkles, Star, Sun, Truck, UserRound,
  Upload, Video, Wallet, X, Zap, ZoomIn, ZoomOut,
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { formatPrice, salesData } from './data';
import { useStore } from './store';
import {
  apiRequest,
  carouselSlidesFromApi,
  DEFAULT_CAROUSEL_SLIDES,
  productDiscountPercent,
  productFromApi,
  productMediaFrom,
  productPageFromApi,
  PRODUCT_BATCH_SIZE,
} from './api';

const BATCH_SIZE = PRODUCT_BATCH_SIZE;
const MAX_PROMO_SLIDES = 3;
const CORE_CATEGORIES = ['Electronics', 'Cosmetics', 'Beauty', 'Toys'];
const navItems = [
  { id: 'shop', label: 'Shop', icon: ShoppingBag },
  { id: 'orders', label: 'My orders', icon: Package },
  { id: 'wallet', label: 'My wallet', icon: Wallet },
  { id: 'account', label: 'My account', icon: UserRound },
  { id: 'admin', label: 'Admin studio', icon: LayoutDashboard },
];
const categoryIcon = (category) => ({
  'All Products': ShoppingBag,
  Electronics: Cpu,
  Cosmetics: Sparkles,
  Beauty: Heart,
  Toys: Package,
}[category] || Package);
const displayCategoryName = (category) => {
  const value = typeof category === 'string' ? category.trim() : '';
  const coreCategory = CORE_CATEGORIES.find((entry) => entry.toLowerCase() === value.toLowerCase());
  if (coreCategory) return coreCategory;
  if (['electronic', 'electronics'].includes(value.toLowerCase())) return 'Electronics';
  if (['toy', 'toys'].includes(value.toLowerCase())) return 'Toys';
  return value;
};
const appendUniqueProducts = (current, next) => {
  const seen = new Set(current.map((product) => product.id));
  return [...current, ...next.filter((product) => !seen.has(product.id))];
};

async function uploadAdminImage(file, adminKey) {
  if (!file) throw new Error('Choose an image to upload.');
  if (!adminKey) throw new Error('Admin authorization is required to upload banner images.');
  const formData = new FormData();
  formData.append('image', file);
  return apiRequest('/admin/media', { method: 'POST', adminKey, body: formData });
}

function App() {
  const { theme, toggleTheme, cart, cartCount, addToCart, changeQuantity, wishlist, toggleWishlist, comparison, toggleCompare, token, user, setSession, clearSession, clearCart } = useStore();
  const [liveProducts, setLiveProducts] = useState(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [searchError, setSearchError] = useState('');
  const [searchRetry, setSearchRetry] = useState(0);
  const [catalogPageInfo, setCatalogPageInfo] = useState({ page: 1, pages: 1, total: 0 });
  const [serverCategories, setServerCategories] = useState([]);
  const [serverSearchProducts, setServerSearchProducts] = useState(null);
  const [searchPageInfo, setSearchPageInfo] = useState({ page: 1, pages: 1, total: 0 });
  const [searchLoading, setSearchLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');
  const [carouselLoading, setCarouselLoading] = useState(true);
  const [carouselError, setCarouselError] = useState('');
  const [carouselRetry, setCarouselRetry] = useState(0);
  const [categoryError, setCategoryError] = useState('');
  const [activeNav, setActiveNav] = useState('shop');
  const [authorizedAdminKey, setAuthorizedAdminKey] = useState('');
  const [carouselSlides, setCarouselSlides] = useState(DEFAULT_CAROUSEL_SLIDES);
  const [category, setCategory] = useState('All Products');
  const [sortBy, setSortBy] = useState('featured');
  const [dealsOnly, setDealsOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [orderCount, setOrderCount] = useState(0);
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productRouteLoading, setProductRouteLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [tracking, setTracking] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [policyPage, setPolicyPage] = useState('');
  const activeCatalogQuery = useRef('');

  const catalog = liveProducts ?? [];
  const availableCategories = useMemo(() => {
    const allCategories = [...new Set([...serverCategories, ...catalog.map((product) => product.category).filter(Boolean)]
      .map(displayCategoryName).filter(Boolean))];
    const preferred = CORE_CATEGORIES;
    const preferredNames = new Set(preferred.map((item) => item.toLowerCase()));
    return ['All Products', ...preferred, ...allCategories
      .filter((item) => !preferredNames.has(item.toLowerCase()))
      .sort((left, right) => left.localeCompare(right))];
  }, [catalog, serverCategories]);
  activeCatalogQuery.current = `${search.trim()}\u0000${category === 'All Products' ? '' : category}`;

  useEffect(() => {
    let active = true;
    setCatalogLoading(true);
    setCatalogError('');
    apiRequest(`/products?page=1&limit=${BATCH_SIZE}`)
      .then((result) => {
        if (active) {
          const page = productPageFromApi(result, 1);
          setLiveProducts(page.items.map(productFromApi));
          setCatalogPageInfo(page);
          setCatalogError('');
        }
      })
      .catch((error) => {
        if (active) {
          setCatalogError(error.message);
          notify(error.message);
        }
      })
      .finally(() => { if (active) setCatalogLoading(false); });
    return () => { active = false; };
  }, [catalogRetry]);

  useEffect(() => {
    let active = true;
    apiRequest('/products/categories')
      .then(({ categories: result }) => {
        if (active) {
          setServerCategories(result);
          setCategoryError('');
        }
      })
      .catch((error) => {
        if (active) setCategoryError(error.message);
      });
    return () => { active = false; };
  }, [catalogRetry]);

  useEffect(() => {
    let active = true;
    setCarouselLoading(true);
    setCarouselError('');
    apiRequest('/storefront/carousel')
      .then(({ slides }) => {
        if (active) setCarouselSlides(carouselSlidesFromApi(slides).filter((slide) => slide.active));
      })
      .catch((error) => {
        if (active) {
          setCarouselError(error.message);
          notify(error.message);
        }
      })
      .finally(() => { if (active) setCarouselLoading(false); });
    return () => { active = false; };
  }, [carouselRetry]);

  useEffect(() => {
    const query = search.trim();
    const selectedCategory = category === 'All Products' ? '' : category;
    if (!query && !selectedCategory) {
      setServerSearchProducts(null);
      setSearchPageInfo({ page: 1, pages: 1, total: 0 });
      setSearchLoading(false);
      setSearchError('');
      return undefined;
    }
    let active = true;
    setSearchPageInfo({ page: 1, pages: 1, total: 0 });
    setSearchLoading(true);
    setSearchError('');
    setLoadMoreError('');
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ page: '1', limit: String(BATCH_SIZE) });
      if (query) params.set('q', query);
      if (selectedCategory) params.set('category', selectedCategory);
      apiRequest(`/products?${params.toString()}`)
        .then((result) => {
          if (!active) return;
          const page = productPageFromApi(result, 1);
          setServerSearchProducts(page.items.map(productFromApi));
          setSearchPageInfo(page);
          setCatalogError('');
          setSearchError('');
        })
        .catch((error) => {
          if (active) {
            setSearchError(error.message);
            notify(error.message);
          }
        })
        .finally(() => { if (active) setSearchLoading(false); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [search, category, searchRetry]);

  useEffect(() => {
    if (!token) {
      setOrderCount(0);
      return undefined;
    }
    let active = true;
    apiRequest('/orders/mine', { token })
      .then(({ orders: result }) => { if (active) setOrderCount(result.length); })
      .catch((error) => { if (active) notify(error.message); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    apiRequest('/auth/me', { token })
      .then(({ user: currentUser }) => { if (active) setSession(token, currentUser); })
      .catch((error) => { if (active) { clearSession(); notify(error.message); } });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const title = selectedProduct
      ? `${selectedProduct.name} | BazarMax`
      : activeNav === 'admin-carousel' ? 'Carousel manager | BazarMax'
        : activeNav === 'policy' ? `${policyContent[policyPage]?.title || 'Customer service'} | BazarMax`
          : activeNav === 'shop' ? 'BazarMax — Everyday, better.' : `${navItems.find((item) => item.id === activeNav)?.label || 'BazarMax'} | BazarMax`;
    document.title = title;
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = selectedProduct
      ? `${selectedProduct.name} from BazarMax. Thoughtful finds, delivered across Bangladesh.`
      : 'BazarMax — thoughtful finds, delivered across Bangladesh.';
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = `${window.location.origin}${selectedProduct
      ? `/products/${selectedProduct.slug}`
      : activeNav === 'admin-carousel' ? '/admin/carousel'
        : activeNav === 'admin' ? '/admin'
          : activeNav === 'account' ? '/account'
            : activeNav === 'policy' ? `/policies/${policyPage}` : '/'}`;
  }, [selectedProduct, activeNav, policyPage]);

  useEffect(() => {
    let active = true;
    const syncProductRoute = async () => {
      const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
      if (pathname === '/admin/carousel') {
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setActiveNav('admin-carousel');
        return;
      }
      if (pathname === '/admin') {
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setActiveNav('admin');
        return;
      }
      if (pathname === '/account') {
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setPolicyPage('');
        setActiveNav('account');
        return;
      }
      const policyMatch = pathname.match(/^\/policies\/(returns|shipping|privacy|terms|customer-service)$/);
      if (policyMatch) {
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setPolicyPage(policyMatch[1]);
        setActiveNav('policy');
        return;
      }
      const slug = window.location.pathname.match(/^\/products\/([^/]+)\/?$/)?.[1];
      if (!slug) {
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setPolicyPage('');
        if (['admin', 'admin-carousel', 'account', 'policy'].includes(activeNav)) setActiveNav('shop');
        return;
      }
      if (selectedProduct?.slug === slug) {
        setProductRouteLoading(false);
        return;
      }
      if (catalogLoading) {
        setProductRouteLoading(true);
        return;
      }
      const found = catalog.find((product) => product.slug === slug);
      if (found) {
        setProductRouteLoading(false);
        setSelectedProduct(found);
        return;
      }
      setProductRouteLoading(true);
      try {
        const { product } = await apiRequest(`/products/${encodeURIComponent(slug)}`);
        if (active) setSelectedProduct(productFromApi(product));
      } catch (error) {
        if (active) {
          setSelectedProduct(null);
          notify(error.message);
        }
      } finally {
        if (active) setProductRouteLoading(false);
      }
    };
    syncProductRoute();
    window.addEventListener('popstate', syncProductRoute);
    return () => {
      active = false;
      window.removeEventListener('popstate', syncProductRoute);
    };
  }, [activeNav, catalog, catalogLoading, selectedProduct]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = (serverSearchProducts || catalog).filter((product) => {
      const matchesCategory = category === 'All Products' || displayCategoryName(product.category) === category;
      const matchesSearch = !query || `${product.name} ${product.category} ${product.tag || ''}`.toLowerCase().includes(query);
      const matchesDeals = !dealsOnly || productDiscountPercent(product) > 0;
      return matchesCategory && matchesSearch && matchesDeals;
    });
    if (sortBy === 'price-low') return filtered.sort((a, b) => Number(a.price) - Number(b.price));
    if (sortBy === 'price-high') return filtered.sort((a, b) => Number(b.price) - Number(a.price));
    if (sortBy === 'discount') return filtered.sort((a, b) => productDiscountPercent(b) - productDiscountPercent(a));
    return filtered;
  }, [catalog, category, dealsOnly, search, serverSearchProducts, sortBy]);
  const suggestions = search.trim() ? (serverSearchProducts || catalog).filter((product) => product.name.toLowerCase().includes(search.toLowerCase())).slice(0, 3) : [];
  const subtotal = cart.reduce((sum, product) => sum + product.price * product.quantity, 0);

  const notify = (message) => setToast(message);
  const openProduct = (product) => {
    window.history.pushState({}, '', `/products/${product.slug}`);
    setSelectedProduct(product);
  };
  const closeProduct = () => {
    window.history.replaceState({}, '', '/');
    setSelectedProduct(null);
  };
  const openAccount = () => {
    if (!user) {
      setAccountOpen(true);
      return;
    }
    if (window.location.pathname !== '/account') window.history.pushState({}, '', '/account');
    setSelectedProduct(null);
    setPolicyPage('');
    setActiveNav('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const navigatePolicy = (page) => {
    window.history.pushState({}, '', `/policies/${page}`);
    setSelectedProduct(null);
    setPolicyPage(page);
    setActiveNav('policy');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const addProduct = (product) => {
    addToCart(product);
    notify(`${product.name} added to your bag`);
  };
  const selectNav = (id) => {
    const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
    const nextPath = id === 'admin' ? '/admin' : id === 'account' ? '/account' : '/';
    if (id === 'admin' || id === 'account' || pathname === '/admin' || pathname === '/admin/carousel' || pathname === '/account' || pathname.startsWith('/products/') || pathname.startsWith('/policies/')) {
      if (pathname !== nextPath) window.history.pushState({}, '', nextPath);
    }
    if (id !== 'shop' || pathname.startsWith('/products/')) setSelectedProduct(null);
    setPolicyPage('');
    setActiveNav(id);
    setSearch('');
    setDealsOnly(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const openCarouselManager = () => {
    if (window.location.pathname !== '/admin/carousel') window.history.pushState({}, '', '/admin/carousel');
    setSelectedProduct(null);
    setActiveNav('admin-carousel');
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const leaveAdminRoute = () => {
    const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
    if (pathname === '/admin' || pathname === '/admin/carousel' || pathname === '/account' || pathname.startsWith('/policies/') || pathname.startsWith('/products/')) {
      window.history.pushState({}, '', '/');
      setSelectedProduct(null);
    }
  };
  const selectCategory = (item) => {
    leaveAdminRoute();
    setCategory(item === 'All Products' ? item : displayCategoryName(item));
    setDealsOnly(false);
    setActiveNav('shop');
    setTimeout(() => document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' }), 0);
  };
  const submitSearch = (event) => {
    event.preventDefault();
    leaveAdminRoute();
    setActiveNav('shop');
    setSearchOpen(false);
    setTimeout(() => document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' }), 0);
  };
  const handleCampaignAction = (slide) => {
    if (slide.actionType === 'link' && slide.actionValue) {
      window.location.assign(slide.actionValue);
      return;
    }
    if (slide.actionType === 'deals' || slide.dealsOnly) {
      selectDeals();
      return;
    }
    setCategory(slide.actionType === 'category' ? slide.actionValue || slide.category : slide.category || 'All Products');
    setDealsOnly(false);
    setSearch('');
    setActiveNav('shop');
    setTimeout(() => document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' }), 0);
  };
  const saveCarouselSlides = (slides) => {
    setCarouselSlides(carouselSlidesFromApi(slides).filter((slide) => slide.active));
  };
  const loadMoreProducts = async () => {
    const isFiltered = Boolean(search.trim() || category !== 'All Products');
    const pageInfo = isFiltered ? searchPageInfo : catalogPageInfo;
    if (loadingMore || searchLoading || pageInfo.page >= pageInfo.pages) return;
    const queryKey = activeCatalogQuery.current;
    const nextPage = pageInfo.page + 1;
    const params = new URLSearchParams({ page: String(nextPage), limit: String(BATCH_SIZE) });
    if (isFiltered && search.trim()) params.set('q', search.trim());
    if (isFiltered && category !== 'All Products') params.set('category', category);
    setLoadingMore(true);
    setLoadMoreError('');
    try {
      const result = await apiRequest(`/products?${params.toString()}`);
      if (queryKey !== activeCatalogQuery.current) return;
      const page = productPageFromApi(result, nextPage);
      const nextProducts = page.items.map(productFromApi);
      if (isFiltered) {
        setServerSearchProducts((current) => appendUniqueProducts(current || [], nextProducts));
        setSearchPageInfo(page);
      } else {
        setLiveProducts((current) => appendUniqueProducts(current || [], nextProducts));
        setCatalogPageInfo(page);
      }
    } catch (error) {
      setLoadMoreError(error.message);
      notify(error.message);
    } finally {
      setLoadingMore(false);
    }
  };
  const selectDeals = () => {
    leaveAdminRoute();
    setSearch('');
    setCategory('All Products');
    setDealsOnly(true);
    setActiveNav('shop');
    setMobileNavOpen(false);
    setTimeout(() => document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' }), 0);
  };
  const syncSavedProduct = (rawProduct, created, previousProduct) => {
    const savedProduct = productFromApi(rawProduct);
    const wasVisible = previousProduct ? previousProduct.visible !== false : false;
    const isVisible = savedProduct.visible !== false;
    const totalDelta = (created && isVisible) || (!wasVisible && isVisible) ? 1 : wasVisible && !isVisible ? -1 : 0;
    setLiveProducts((current) => {
      const currentProducts = current || [];
      if (!isVisible) return currentProducts.filter((product) => product.id !== savedProduct.id);
      const alreadyLoaded = currentProducts.some((product) => product.id === savedProduct.id);
      if (alreadyLoaded) return currentProducts.map((product) => product.id === savedProduct.id ? savedProduct : product);
      if (created || !wasVisible) return [savedProduct, ...currentProducts].slice(0, BATCH_SIZE);
      return currentProducts;
    });
    setCatalogPageInfo((current) => {
      const total = Math.max(0, current.total + totalDelta);
      return { page: 1, total, pages: Math.ceil(total / BATCH_SIZE) };
    });
    setServerSearchProducts(null);
    setSearchPageInfo({ page: 1, pages: 1, total: 0 });
    setSearch('');
    setCategory('All Products');
    setDealsOnly(false);
  };

  return (
    <div className={`app-shell min-h-screen bg-[#f7f8f6] text-[#202520] transition-colors duration-300 dark:bg-[#141815] dark:text-[#eff3ed] ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <FixedSidebar
        activeNav={activeNav}
        category={category}
        categories={availableCategories}
        dealsOnly={dealsOnly}
        collapsed={sidebarCollapsed}
        open={mobileNavOpen}
        orderCount={orderCount}
        cartCount={cartCount()}
        onToggleCollapsed={() => setSidebarCollapsed((collapsed) => !collapsed)}
        onClose={() => setMobileNavOpen(false)}
        onSelectNav={selectNav}
        onSelectCategory={selectCategory}
        onSelectDeals={selectDeals}
        onOpenCarouselManager={openCarouselManager}
        onOpenAccount={openAccount}
        onOpenCart={() => setCartOpen(true)}
      />
      <div className="workspace">
        <div className="announcement">
          <Sparkles size={13} /> Thoughtful finds, delivered with care <span className="announcement-code">MADE FOR BD</span>
          <span className="announcement-divider">·</span> Shop everyday favourites
          <button aria-label="Dismiss announcement" onClick={(event) => event.currentTarget.parentElement.remove()}><X size={14} /></button>
        </div>
        <Navbar
          activeNav={activeNav}
          category={category}
          categories={availableCategories}
          categoryError={categoryError}
          mobileNavOpen={mobileNavOpen}
          search={search}
          searchOpen={searchOpen}
          suggestions={suggestions}
          orderCount={orderCount}
          cartCount={cartCount()}
          theme={theme}
          user={user}
          onToggleMenu={() => setMobileNavOpen((open) => !open)}
          onSelectNav={selectNav}
          onSelectCategory={selectCategory}
          onSubmitSearch={submitSearch}
          onSearchChange={(value) => { leaveAdminRoute(); setSearch(value); setActiveNav('shop'); }}
          onSearchFocus={() => setSearchOpen(true)}
          onSearchBlur={() => setTimeout(() => setSearchOpen(false), 150)}
          onClearSearch={() => setSearch('')}
          onSuggestionSelect={(product) => { leaveAdminRoute(); setSearch(product.name); setActiveNav('shop'); }}
          onToggleTheme={toggleTheme}
          onOpenAccount={openAccount}
          onOpenCart={() => setCartOpen(true)}
        />

        <main>
        {productRouteLoading && <div className="route-loading" role="status" aria-live="polite"><span className="loading-spinner" /> Loading product details…</div>}
        {activeNav === 'shop' && selectedProduct && <ProductDetailsPage
          key={selectedProduct.slug}
          product={selectedProduct}
          products={catalog}
          token={token}
          isLoved={wishlist.includes(selectedProduct.id)}
          onLove={() => toggleWishlist(selectedProduct.id)}
          onAdd={() => addProduct(selectedProduct)}
          onOpen={openProduct}
          onClose={closeProduct}
          onNotify={notify}
        />}
        {activeNav === 'shop' && !selectedProduct && (
          <>
            <DiscountCarousel
              slides={carouselSlides}
              loading={carouselLoading}
              error={carouselError}
              onRetry={() => setCarouselRetry((retry) => retry + 1)}
              onAction={handleCampaignAction}
              canEdit={Boolean(authorizedAdminKey)}
              onEdit={openCarouselManager}
            />
            <HomeFeatured products={catalog} wishlist={wishlist} comparison={comparison}
              onLove={toggleWishlist} onCompare={toggleCompare} onAdd={addProduct} onOpen={openProduct} />
            <ProductSection
              products={filteredProducts}
              categories={availableCategories}
              category={category}
              search={search}
              sortBy={sortBy}
              dealsOnly={dealsOnly}
              loading={catalogLoading}
              searchLoading={searchLoading}
              loadingMore={loadingMore}
              loadMoreError={loadMoreError}
              totalProducts={search.trim() || category !== 'All Products' ? searchPageInfo.total : catalogPageInfo.total}
              canLoadMore={(search.trim() || category !== 'All Products')
                ? searchPageInfo.page < searchPageInfo.pages
                : catalogPageInfo.page < catalogPageInfo.pages}
              error={search.trim() || category !== 'All Products' ? searchError : catalogError}
              onRetry={() => search.trim() || category !== 'All Products'
                ? setSearchRetry((retry) => retry + 1)
                : setCatalogRetry((retry) => retry + 1)}
              comparison={comparison}
              wishlist={wishlist}
              onCategoryChange={selectCategory}
              onSortChange={setSortBy}
              onClearSearch={() => setSearch('')}
              onClearDeals={() => setDealsOnly(false)}
              onCompare={() => setCompareOpen(true)}
              onClearComparison={() => comparison.forEach((id) => toggleCompare(id))}
              onLove={toggleWishlist}
              onCompareProduct={toggleCompare}
              onAdd={addProduct}
              onOpen={openProduct}
              onLoadMore={loadMoreProducts}
            />
            <PersonalizedCategories token={token} onOpen={openProduct} onAdd={addProduct}
              onSignIn={openAccount} onSelectCategory={selectCategory} />

            <section className="trust-row">
              <div><span className="trust-icon"><Truck size={17} /></span><span><b>Delivery across Bangladesh</b><small>No delivery fee is added to order totals.</small></span></div>
              <div><span className="trust-icon"><ShieldCheck size={17} /></span><span><b>Cash on delivery</b><small>Pay when your order arrives.</small></span></div>
              <div><span className="trust-icon"><BadgeCheck size={17} /></span><span><b>Verified delivery</b><small>Delivery completion uses a one-time code.</small></span></div>
              <div><span className="trust-icon"><Heart size={17} /></span><span><b>7-day returns</b><small>Request a return within seven days.</small></span></div>
            </section>
          </>
        )}
        {activeNav === 'orders' && <OrdersView tracking={tracking} setTracking={setTracking} token={token} onNotify={notify} />}
        {activeNav === 'wallet' && <WalletView token={token} onNotify={notify} onSignIn={() => setAccountOpen(true)} />}
        {activeNav === 'account' && <AccountDashboard token={token} user={user} wishlistCount={wishlist.length}
          onUserUpdated={(updatedUser) => setSession(token, updatedUser)}
          onSignIn={() => setAccountOpen(true)} onSignOut={() => { clearSession(); setActiveNav('shop'); window.history.replaceState({}, '', '/'); }}
          onNotify={notify} />}
        {activeNav === 'policy' && <PolicyPage page={policyPage} onBack={() => selectNav('shop')} onNavigatePolicy={navigatePolicy} />}
        {activeNav === 'admin' && <AdminView
          products={catalog}
          token={token}
          authorizedAdminKey={authorizedAdminKey}
          onAdminAuthorized={setAuthorizedAdminKey}
          onOpenCarouselManager={openCarouselManager}
          onOpen={(product) => setSelectedProduct(product)}
          onNotify={notify}
          onProductSaved={syncSavedProduct}
        />}
        {activeNav === 'admin-carousel' && <CarouselManagerPage
          adminKey={authorizedAdminKey}
          onAdminKeyChange={setAuthorizedAdminKey}
          slides={carouselSlides}
          categories={availableCategories.filter((item) => item !== 'All Products')}
          onSaved={saveCarouselSlides}
          onNotify={notify}
          onUploadImage={(file) => uploadAdminImage(file, authorizedAdminKey)}
          onBackToStore={() => {
            window.history.pushState({}, '', '/');
            setActiveNav('shop');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onBackToAdmin={() => {
            window.history.pushState({}, '', '/admin');
            setActiveNav('admin');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />}
        </main>

        <StoreFooter onSelectNav={selectNav} onNavigatePolicy={navigatePolicy} />
      </div>

      <AnimatePresence>{cartOpen && <CartDrawer cart={cart} subtotal={subtotal} onClose={() => setCartOpen(false)} onQuantity={changeQuantity} onCheckout={() => { setCartOpen(false); setCheckoutOpen(true); }} />}</AnimatePresence>
      <AnimatePresence>{compareOpen && <CompareModal items={catalog.filter((product) => comparison.includes(product.id))} onClose={() => setCompareOpen(false)} onRemove={toggleCompare} />}</AnimatePresence>
      <AnimatePresence>{accountOpen && <AccountModal user={null} onClose={() => setAccountOpen(false)} onAuth={(session) => {
        setSession(session.token, session.user);
        setAccountOpen(false);
        window.history.pushState({}, '', '/account');
        setActiveNav('account');
      }} onSignOut={clearSession} wishlistCount={wishlist.length} orderCount={0} />}</AnimatePresence>
      <AnimatePresence>{checkoutOpen && <CheckoutModal cart={cart} subtotal={subtotal} token={token} onClose={() => setCheckoutOpen(false)} onSignIn={() => { setCheckoutOpen(false); setAccountOpen(true); }} onComplete={(order) => { clearCart(); setCheckoutOpen(false); setActiveNav('orders'); setTracking(order.code); setOrderCount((count) => count + 1); notify(`Order ${order.code} placed for ${formatPrice(order.total)}.`); }} onError={notify} />}</AnimatePresence>
      <AnimatePresence>{toast && <motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 15 }}><Check size={16} />{toast}</motion.div>}</AnimatePresence>
    </div>
  );
}

function FixedSidebar({
  activeNav, category, categories: categoryNames, dealsOnly, collapsed, open, orderCount, cartCount,
  onToggleCollapsed, onClose, onSelectNav, onSelectCategory, onSelectDeals,
  onOpenAccount, onOpenCart, onOpenCarouselManager,
}) {
  const choose = (action) => {
    action();
    onClose();
  };
  return <>
    {open && <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={onClose} />}
    <aside className={`fixed-sidebar ${collapsed ? 'is-collapsed' : ''} ${open ? 'is-open' : ''}`} aria-label="BazarMax navigation">
      <div className="sidebar-brand-row">
        <button className="sidebar-brand" type="button" onClick={() => choose(() => onSelectNav('shop'))} aria-label="BazarMax home">
          <span className="brand-mark"><Leaf size={18} strokeWidth={2.2} /></span>
          <span className="sidebar-brand-copy">BazarMax<small>THOUGHTFUL FINDS, MADE CLOSE</small></span>
        </button>
        <button className="sidebar-collapse" type="button" onClick={onToggleCollapsed} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}>
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
        <button className="sidebar-close" type="button" onClick={onClose} aria-label="Close navigation"><X size={18} /></button>
      </div>
      <div className="sidebar-scroll">
        <span className="sidebar-group-label">DISCOVER</span>
        <button className={`sidebar-link ${activeNav === 'shop' && category === 'All Products' && !dealsOnly ? 'active' : ''}`} type="button" title="Shop all products" onClick={() => choose(() => { onSelectNav('shop'); onSelectCategory('All Products'); })}>
          <ShoppingBag size={17} /><span className="sidebar-link-copy">All products</span>
        </button>
        <button className={`sidebar-link sidebar-deals ${dealsOnly ? 'active' : ''}`} type="button" title="Hot discounts" onClick={() => choose(onSelectDeals)}>
          <Zap size={17} /><span className="sidebar-link-copy">Hot discounts</span><span className="sidebar-hot">HOT</span>
        </button>
        <span className="sidebar-group-label">CATEGORIES</span>
        <div className="sidebar-categories">
          {categoryNames.slice(1).map((item) => { const Icon = categoryIcon(item); return <button key={item} className={`sidebar-link ${activeNav === 'shop' && category === item ? 'active' : ''}`} type="button" title={item} onClick={() => choose(() => onSelectCategory(item))}>
            <Icon size={16} /><span className="sidebar-link-copy">{item}</span>
          </button>; })}
        </div>
        <span className="sidebar-group-label">YOUR BAZARMAX</span>
        {navItems.filter((item) => item.id !== 'shop').map((item) => <button key={item.id} className={`sidebar-link ${activeNav === item.id ? 'active' : ''}`} type="button" title={item.label} onClick={() => choose(() => onSelectNav(item.id))}>
          <item.icon size={17} /><span className="sidebar-link-copy">{item.label}</span>{item.id === 'orders' && orderCount > 0 && <span className="sidebar-count">{orderCount}</span>}
        </button>)}
        <button className={`sidebar-link ${activeNav === 'admin-carousel' ? 'active' : ''}`} type="button" title="Carousel manager" onClick={() => choose(onOpenCarouselManager)}>
          <Sparkles size={17} /><span className="sidebar-link-copy">Carousel manager</span>
        </button>
        <button className="sidebar-link" type="button" title={`Shopping bag, ${cartCount} items`} onClick={() => choose(onOpenCart)}>
          <ShoppingBag size={17} /><span className="sidebar-link-copy">Your bag</span>{cartCount > 0 && <span className="sidebar-count">{cartCount}</span>}
        </button>
        <button className="sidebar-link" type="button" title="Your account" onClick={() => choose(onOpenAccount)}>
          <UserRound size={17} /><span className="sidebar-link-copy">Your account</span>
        </button>
        <div className="sidebar-highlight">
          <span className="sidebar-highlight-icon"><Truck size={16} /></span>
          <span className="sidebar-link-copy"><b>Across Bangladesh</b><small>Thoughtful finds, delivered with care.</small></span>
        </div>
      </div>
      <div className="sidebar-foot">
        <span className="sidebar-live-dot" />
        <span className="sidebar-link-copy">Here for the little things</span>
      </div>
    </aside>
  </>;
}

function Navbar({
  activeNav, category, categories: categoryNames, categoryError, mobileNavOpen, search, searchOpen, suggestions, orderCount,
  cartCount, theme, user, onToggleMenu, onSelectNav, onSelectCategory, onSubmitSearch,
  onSearchChange, onSearchFocus, onSearchBlur, onClearSearch, onSuggestionSelect,
  onToggleTheme, onOpenAccount, onOpenCart,
}) {
  return <header className="site-header">
    <div className="header-main">
      <button className="mobile-menu icon-button" aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileNavOpen} onClick={onToggleMenu}>{mobileNavOpen ? <X size={20} /> : <Menu size={20} />}</button>
      <button className="brand" onClick={() => onSelectNav('shop')} aria-label="BazarMax home">
        <span className="brand-mark"><Leaf size={18} strokeWidth={2.2} /></span>
        <span>BazarMax<small>THOUGHTFUL FINDS, MADE CLOSE</small></span>
      </button>
      <nav className="main-nav" aria-label="Main navigation">
        {navItems.map((item) => <button key={item.id} className={activeNav === item.id ? 'nav-link active' : 'nav-link'} onClick={() => onSelectNav(item.id)}>
          {item.label}{item.id === 'shop' && <ChevronDown size={13} />}
        </button>)}
      </nav>
      <form className="navbar-search" role="search" onSubmit={onSubmitSearch}>
        <Search size={17} aria-hidden="true" />
        <input value={search} onChange={(event) => onSearchChange(event.target.value)} onFocus={onSearchFocus} onBlur={onSearchBlur} placeholder="Search products..." aria-label="Search products" aria-controls="navbar-suggestions" aria-expanded={searchOpen && suggestions.length > 0} />
        {search && <button className="search-clear" type="button" aria-label="Clear search" onClick={onClearSearch}><X size={15} /></button>}
        <button className="navbar-search-submit" type="submit" aria-label="Submit search"><ArrowRight size={16} /></button>
        {searchOpen && suggestions.length > 0 && <div className="suggestions" id="navbar-suggestions">{suggestions.map((product) => <button type="button" key={product.id} onMouseDown={() => onSuggestionSelect(product)}><Search size={13} />{product.name}<span>{product.category}</span></button>)}</div>}
      </form>
      <div className="header-actions">
        <button className="header-orders" onClick={() => onSelectNav('orders')} aria-label={`My orders, ${orderCount} orders`}><Package size={17} /><span>Orders</span>{orderCount > 0 && <b>{orderCount}</b>}</button>
        <button className="icon-button theme-toggle" aria-label="Toggle dark mode" onClick={onToggleTheme}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button>
        <button className="icon-button account-button" aria-label={user ? `Your account, ${user.name}` : 'Your account'} onClick={onOpenAccount}><UserRound size={18} />{user && <i className="account-status-dot" />}</button>
        <button className="bag-button" onClick={onOpenCart} aria-label={`Shopping bag, ${cartCount} items`}>
          <ShoppingBag size={18} /><span>Bag</span><b>{cartCount}</b>
        </button>
      </div>
    </div>
    <nav className="header-category-nav" aria-label="Shop categories">
      {categoryNames.map((item) => { const Icon = categoryIcon(item); return <button key={item} className={activeNav === 'shop' && category === item ? 'header-category active' : 'header-category'} onClick={() => onSelectCategory(item)}><Icon size={15} />{item}</button>; })}
      {categoryError && <span className="category-load-note" role="status">Category list is temporarily unavailable.</span>}
    </nav>
  </header>;
}

function DiscountCarousel({ slides, loading, error, onRetry, onAction, canEdit = false, onEdit }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    setActiveIndex((index) => Math.min(index, Math.max(0, slides.length - 1)));
  }, [slides.length]);
  useEffect(() => {
    if (paused || slides.length < 2) return undefined;
    const timer = setInterval(() => setActiveIndex((index) => (index + 1) % slides.length), 6500);
    return () => clearInterval(timer);
  }, [paused, slides.length]);
  const showSlide = (index) => setActiveIndex((index + slides.length) % slides.length);
  const handleBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
  };

  if (!slides.length) return null;
  return <section
    className="discount-carousel"
    aria-label="Discounts and featured collections"
    aria-roledescription="carousel"
    aria-busy={loading}
    onMouseEnter={() => setPaused(true)}
    onMouseLeave={() => setPaused(false)}
    onFocusCapture={() => setPaused(true)}
    onBlurCapture={handleBlur}
  >
    <div className="promo-viewport">
      <div className="promo-track" style={{ transform: `translateX(-${activeIndex * 100}%)` }}>
        {slides.map((slide, index) => {
          const showOverlay = slide.showOverlay !== false;
          const showButton = slide.showButton !== false;
          const showBadge = slide.showBadge !== false;
          const highlightText = slide.highlightText || (slide.discountPercent > 0 ? `${slide.discountPercent}% OFF` : '');
          return <article className={`promo-slide ${showOverlay ? '' : 'promo-slide-clear'}`} key={slide.id} aria-hidden={activeIndex !== index}>
          {slide.image && <img className="promo-slide-image" src={slide.image} alt="" />}
          {showOverlay && <div className="promo-slide-shade" />}
          {(showOverlay || showButton) && <div className={`promo-slide-content ${showOverlay ? '' : 'promo-button-only'}`} lang="bn" dir="auto">
            {showOverlay && <>
              {slide.badge && <span className="promo-badge">{slide.discountPercent > 0 && <Zap size={13} />}{slide.badge}</span>}
              <h1>{slide.title}</h1>
              <p>{slide.description}</p>
            </>}
            {showButton && <button className="button button-promo" onClick={() => onAction(slide)} tabIndex={activeIndex === index ? 0 : -1}>
              {slide.ctaLabel || (slide.dealsOnly ? 'Shop the deals' : 'Explore collection')} <ArrowRight size={16} />
            </button>}
          </div>}
          {showBadge && highlightText && <div className="promo-highlight" lang="bn" dir="auto">{highlightText}</div>}
        </article>;
        })}
      </div>
    </div>
    {loading && <p className="carousel-fetch-status" role="status"><span className="loading-dot" /> Updating promotions…</p>}
    {error && !loading && <p className="carousel-fetch-status carousel-fetch-error" role="alert">Showing saved promotions. <button type="button" onClick={onRetry}>Retry</button></p>}
    {canEdit && <button className="promo-edit" type="button" onClick={onEdit}><Pencil size={14} /> Edit carousel</button>}
    {slides.length > 1 && <>
      <button className="promo-arrow promo-prev" aria-label="Previous promotion" onClick={() => showSlide(activeIndex - 1)}><ChevronLeft size={20} /></button>
      <button className="promo-arrow promo-next" aria-label="Next promotion" onClick={() => showSlide(activeIndex + 1)}><ChevronRight size={20} /></button>
      <div className="promo-indicators" aria-label="Choose promotion">
        {slides.map((slide, index) => <button key={slide.id} className={activeIndex === index ? 'active' : ''} aria-label={`Show promotion ${index + 1}`} aria-current={activeIndex === index ? 'true' : undefined} onClick={() => showSlide(index)} />)}
      </div>
    </>}
  </section>;
}

function ProductSection({
  products: catalog, categories: categoryNames, category, search, sortBy, dealsOnly, loading, searchLoading, loadingMore, loadMoreError,
  totalProducts, canLoadMore, error, onRetry,
  comparison, wishlist, onCategoryChange, onSortChange, onClearSearch, onClearDeals,
  onCompare, onClearComparison, onLove, onCompareProduct, onAdd, onOpen, onLoadMore,
}) {
  return <section className="discover-section" id="discover">
    <div className="section-heading">
      <div><div className="eyebrow"><span /> THE GOOD STUFF</div><h2>Finds worth <em>keeping.</em></h2></div>
      <span className="catalog-count">{catalog.length}{!dealsOnly && totalProducts > catalog.length ? ` of ${totalProducts}` : ''} {catalog.length === 1 ? 'find' : 'finds'}</span>
    </div>
    <div className="product-toolbar">
      <div className="category-pills">
        {categoryNames.map((item) => { const Icon = categoryIcon(item); return <button key={item} className={category === item ? 'category-pill active' : 'category-pill'} aria-pressed={category === item} onClick={() => onCategoryChange(item)}><Icon size={14} />{item}</button>; })}
      </div>
      <div className="product-toolbar-controls">
        {search && <span className="active-search-indicator">Search: <b>{search}</b><button aria-label="Clear search" onClick={onClearSearch}><X size={13} /></button></span>}
        {dealsOnly && <span className="active-search-indicator deals-indicator">Discounted <button aria-label="Clear discount filter" onClick={onClearDeals}><X size={13} /></button></span>}
        <label className="sort-control"><span>Sort by</span><select value={sortBy} onChange={(event) => onSortChange(event.target.value)} aria-label="Sort products">
          <option value="featured">Featured</option>
          <option value="price-low">Price: low to high</option>
          <option value="price-high">Price: high to low</option>
          <option value="discount">Highest discount</option>
        </select></label>
      </div>
    </div>
    {comparison.length > 0 && <div className="compare-bar"><span><b>{comparison.length}</b> item{comparison.length > 1 ? 's' : ''} ready to compare</span><button onClick={onCompare}>Compare items <ArrowRight size={14} /></button><button className="compare-clear" onClick={onClearComparison}>Clear</button></div>}
    <div className="catalog-heading">
      <span>{search || category !== 'All Products' || dealsOnly
        ? `${catalog.length} matching ${catalog.length === 1 ? 'product' : 'products'}`
        : totalProducts > catalog.length ? `Showing ${catalog.length} of ${totalProducts} finds` : 'Shop all finds'}</span>
      <span>{searchLoading ? <><span className="loading-dot" /> Updating results…</> : loading ? <><span className="loading-dot" /> Updating from the shop…</> : 'Thoughtfully picked for you'}</span>
    </div>
    {loading && !catalog.length && <div className="catalog-state"><span className="loading-dot" /><b>Finding the good stuff…</b></div>}
    {error && !loading && <div className="catalog-state catalog-error" role="alert"><b>We couldn’t refresh the {search || category !== 'All Products' ? 'results' : 'catalog'}.</b><span>{error}{catalog.length ? ' Showing the available products for now.' : ''}</span><button className="button button-outline" type="button" onClick={onRetry}>Try again</button></div>}
    {(!!catalog.length || loading || loadingMore) && <div className="product-grid">
      {catalog.map((product, index) => <ProductCard key={product.id} product={product} index={index} isLoved={wishlist.includes(product.id)} isCompared={comparison.includes(product.id)} onLove={() => onLove(product.id)} onCompare={() => onCompareProduct(product.id)} onAdd={() => onAdd(product)} onOpen={() => onOpen(product)} />)}
      {Array.from({ length: loadingMore ? 4 : loading && !catalog.length ? 8 : loading ? 4 : 0 }, (_, index) => <ProductCardSkeleton key={`skeleton-${index}`} />)}
    </div>}
    {!catalog.length && !loading && !error && <div className="empty-search"><Search size={25} /><b>No little treasures found</b><span>Try another search, category, or sort.</span></div>}
    {loadMoreError && <div className="data-state data-state-error" role="alert"><span>More products couldn’t be loaded: {loadMoreError}</span><button className="button button-outline" type="button" onClick={onLoadMore}>Try again</button></div>}
    {canLoadMore && !searchLoading && <div className="catalog-load-more">
      <span>{loadingMore ? 'Bringing in the next shelf…' : `${catalog.length} finds in view${!dealsOnly && totalProducts > catalog.length ? ` · ${totalProducts - catalog.length} more in the shop` : ''}`}</span>
      <button className="button button-outline" type="button" onClick={onLoadMore} disabled={loadingMore}>
        {loadingMore ? <><span className="loading-dot" /> Loading…</> : <>Load More (30) <ArrowRight size={15} /></>}
      </button>
    </div>}
  </section>;
}

function HomeFeatured({ products: catalog, wishlist, comparison, onLove, onCompare, onAdd, onOpen }) {
  const topRated = catalog.filter((product) => Number(product.rating) > 0)
    .sort((left, right) => Number(right.rating) - Number(left.rating)).slice(0, 4);
  const discounted = catalog.filter((product) => productDiscountPercent(product) > 0)
    .sort((left, right) => productDiscountPercent(right) - productDiscountPercent(left)).slice(0, 4);
  const renderCards = (items) => items.map((product, index) => <ProductCard
    key={product.id}
    product={product}
    index={index}
    isLoved={wishlist.includes(product.id)}
    isCompared={comparison.includes(product.id)}
    onLove={() => onLove(product.id)}
    onCompare={() => onCompare(product.id)}
    onAdd={() => onAdd(product)}
    onOpen={() => onOpen(product)}
  />);
  return <section className="home-featured" aria-label="Featured products">
    <div className="home-featured-panel">
      <div className="section-heading"><div><div className="eyebrow"><span /> CUSTOMER FAVOURITES</div><h2>Top rated products</h2></div></div>
      {topRated.length ? <div className="product-grid home-featured-grid">{renderCards(topRated)}</div>
        : <p className="home-section-empty">Approved customer ratings will appear here as reviews are published.</p>}
    </div>
    <div className="home-featured-panel">
      <div className="section-heading"><div><div className="eyebrow"><span /> CURRENT SAVINGS</div><h2>Discounted products</h2></div></div>
      {discounted.length ? <div className="product-grid home-featured-grid">{renderCards(discounted)}</div>
        : <p className="home-section-empty">There are no discounted products at the moment.</p>}
    </div>
  </section>;
}

function PersonalizedCategories({ token, onOpen, onAdd, onSignIn, onSelectCategory }) {
  const [groups, setGroups] = useState([]);
  const [personalized, setPersonalized] = useState(false);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!token) {
      setGroups([]);
      setPersonalized(false);
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    setError('');
    apiRequest('/storefront/recommendations', { token })
      .then((result) => {
        if (!active) return;
        setGroups(result.categories || []);
        setPersonalized(result.personalized === true);
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry, token]);

  return <section className="popular-categories-section">
    <div className="section-heading"><div><div className="eyebrow"><span /> {personalized ? 'BASED ON YOUR ORDERS' : 'POPULAR IN THE SHOP'}</div><h2>Popular Categories for You</h2></div></div>
    {!token && <div className="personalized-state"><p>Sign in to get category picks based on your orders.</p><button className="button button-outline" onClick={onSignIn}>Sign in to personalize</button></div>}
    {token && loading && <div className="data-state" role="status"><span className="loading-spinner" /> Finding categories for you…</div>}
    {token && error && !loading && <div className="data-state data-state-error" role="alert"><span>{error}</span><button className="button button-outline" onClick={() => setRetry((count) => count + 1)}>Try again</button></div>}
    {token && !loading && !error && !groups.some((group) => group.items?.length) && <p className="home-section-empty">There are not enough products to build recommendations yet.</p>}
    {token && !loading && !error && groups.filter((group) => group.items?.length).map((group) => <div className="popular-category-group" key={group.category}>
      <div className="popular-category-heading"><h3>{displayCategoryName(group.category)}</h3><button onClick={() => onSelectCategory(group.category)}>Shop category <ArrowRight size={14} /></button></div>
      <div className="popular-category-products">{group.items.slice(0, 4).map((rawProduct) => {
        const product = productFromApi(rawProduct);
        return <article className="popular-category-product" key={product.id}>
          <button className="popular-product-open" onClick={() => onOpen(product)}><img src={product.image} alt={product.name} loading="lazy" /><span><b>{product.name}</b><small>{formatPrice(product.price)}</small></span></button>
          <button className="popular-product-add" onClick={() => onAdd(product)} disabled={!product.stock}>Add to bag</button>
        </article>;
      })}</div>
    </div>)}
  </section>;
}

function ProductCardSkeleton() {
  return <div className="product-card-skeleton" aria-hidden="true">
    <div className="skeleton-media" />
    <div className="skeleton-copy"><i /><i /><i /><b /></div>
  </div>;
}

function ProductCard({ product, index, isLoved, isCompared, onLove, onCompare, onAdd, onOpen }) {
  const [mediaIndex, setMediaIndex] = useState(0);
  const media = productMediaFrom(product);
  const discount = productDiscountPercent(product);
  const activeMedia = media[mediaIndex];
  useEffect(() => { setMediaIndex(0); }, [product.id]);
  const changeMedia = (event, nextIndex) => {
    event.stopPropagation();
    setMediaIndex((nextIndex + media.length) % media.length);
  };
  return <motion.article className="product-card" initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-35px' }} transition={{ duration: 0.32, delay: (index % 4) * 0.04 }}>
    <div className="product-image-wrap">
      {activeMedia?.type === 'video' ? <div className="media-video-slide">
        <video key={activeMedia.url} src={activeMedia.url} poster={activeMedia.poster || product.image || undefined} playsInline muted loop controls preload="metadata" aria-label={`${product.name} product video`} />
        <span className="media-type-badge"><Video size={12} /> Product video</span>
      </div> : activeMedia?.type === 'image' ? <button className="product-image-button" type="button" onClick={onOpen} aria-label={`View ${product.name}`}><img src={activeMedia.url} alt={product.name} loading="lazy" /></button> : <div className="media-placeholder"><Package size={28} /><span>Product photo unavailable</span></div>}
      {media.some((item) => item.type === 'video') && activeMedia?.type !== 'video' && <span className="media-video-indicator"><Video size={12} /> Video</span>}
      {media.length > 1 && <div className="media-carousel-controls">
        <button className="media-arrow media-prev" type="button" aria-label="Previous product image" onClick={(event) => changeMedia(event, mediaIndex - 1)}><ChevronLeft size={16} /></button>
        <button className="media-arrow media-next" type="button" aria-label="Next product image" onClick={(event) => changeMedia(event, mediaIndex + 1)}><ChevronRight size={16} /></button>
        <div className="media-dots" aria-label="Product media">
          {media.map((item, dotIndex) => <button key={`${item.type}:${item.url}`} type="button" className={mediaIndex === dotIndex ? 'active' : ''} aria-label={`Show ${item.type} ${dotIndex + 1} of ${media.length}`} aria-current={mediaIndex === dotIndex ? 'true' : undefined} onClick={(event) => changeMedia(event, dotIndex)} />)}
        </div>
      </div>}
      <span className={`product-tag ${product.tag === 'Flash sale' ? 'tag-flash' : ''}`}>{product.tag === 'Flash sale' && <Zap size={11} />}{product.tag}{product.saleEndsAt && <FlashCountdown endsAt={product.saleEndsAt} />}</span>
      {discount > 0 && <span className="discount-tag">-{discount}% OFF</span>}
      <div className="product-actions">
        <button type="button" className={isLoved ? 'round-action loved' : 'round-action'} onClick={onLove} aria-label={isLoved ? 'Remove from wishlist' : 'Add to wishlist'}><Heart size={16} fill={isLoved ? 'currentColor' : 'none'} /></button>
        <button type="button" className={isCompared ? 'round-action compare-active' : 'round-action'} onClick={onCompare} aria-label={isCompared ? 'Remove from comparison' : 'Compare product'}><SlidersHorizontal size={15} /></button>
      </div>
    </div>
    <div className="product-card-info">
      <span className="product-category">{product.category}</span>
      <button className="product-title" type="button" onClick={onOpen}>{product.name}</button>
      <div className="product-meta">
        <span className="product-rating"><Star size={12} fill="currentColor" /> {product.rating || 'New'} <small>({product.reviews || 0})</small></span>
        {product.sold > 0 && <span className="sold-count">{product.sold.toLocaleString()} sold</span>}
      </div>
      <div className="product-price-row"><strong className="product-price">{formatPrice(product.price)}</strong>{product.oldPrice > product.price && <del>{formatPrice(product.oldPrice)}</del>}</div>
      <div className="product-card-actions">
        <button className="add-to-cart-button" type="button" onClick={onAdd}><Plus size={15} /> Add to cart</button>
        <button className="view-details-button" type="button" onClick={onOpen}>Details <ArrowRight size={14} /></button>
      </div>
    </div>
  </motion.article>;
}

function FlashCountdown({ endsAt }) {
  const [remaining, setRemaining] = useState(Math.max(0, endsAt - Date.now()));
  useEffect(() => {
    const timer = setInterval(() => setRemaining(Math.max(0, endsAt - Date.now())), 1000);
    return () => clearInterval(timer);
  }, [endsAt]);
  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  return <small className="flash-countdown">{hours}h {String(minutes).padStart(2, '0')}m</small>;
}

function OrdersView({ tracking, setTracking, token, onNotify }) {
  const [orders, setOrders] = useState([]);
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [ordersLoading, setOrdersLoading] = useState(Boolean(token));
  const [ordersError, setOrdersError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  useEffect(() => {
    if (!token) {
      setOrders([]);
      setOrdersLoading(false);
      setOrdersError('');
      return undefined;
    }
    let active = true;
    setOrdersLoading(true);
    setOrdersError('');
    apiRequest('/orders/mine', { token })
      .then(({ orders: result }) => { if (active) setOrders(result); })
      .catch((error) => {
        if (active) {
          setOrdersError(error.message);
          onNotify(error.message);
        }
      })
      .finally(() => { if (active) setOrdersLoading(false); });
    return () => { active = false; };
  }, [token, retryCount]);
  useEffect(() => {
    if (!token || !tracking.trim() || ['delivered', 'cancelled'].includes(trackedOrder?.status)) return undefined;
    let active = true;
    let failed = false;
    const refresh = () => apiRequest(`/orders/${encodeURIComponent(tracking.trim())}`, { token })
      .then(({ order }) => { if (active) setTrackedOrder(order); })
      .catch((error) => { failed = true; if (active) onNotify(error.message); });
    const timer = setInterval(() => { if (!failed) refresh(); }, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [token, tracking, trackedOrder?.status]);
  const trackOrder = async () => {
    if (!token) return onNotify('Sign in to track your orders.');
    if (!tracking.trim()) return;
    setLoading(true);
    try {
      const { order } = await apiRequest(`/orders/${encodeURIComponent(tracking.trim())}`, { token });
      setTrackedOrder(order);
    } catch (error) {
      setTrackedOrder(null);
      onNotify(error.message);
    } finally {
      setLoading(false);
    }
  };
  return <section className="portal-page"><div className="eyebrow"><span /> YOUR LITTLE CORNER</div><h1>Your <em>orders.</em></h1><p className="portal-lead">Good things are on their way. Keep an eye on them here.</p><div className="tracking-box"><div><span className="tracking-icon"><Truck size={19} /></span><div><b>Track an order</b><small>Enter your order code to see its status.</small></div></div><form onSubmit={(event) => { event.preventDefault(); trackOrder(); }}><input value={tracking} onChange={(event) => { setTracking(event.target.value); setTrackedOrder(null); }} placeholder="Enter your order code" /><button className="button button-dark" disabled={loading}>{loading ? 'Checking…' : <>Track <ArrowRight size={14} /></>}</button></form>{trackedOrder && <div className="tracking-result"><span className="tracking-dot" /> {trackedOrder.code} · {trackedOrder.status.replaceAll('_', ' ')}</div>}</div><div className="portal-heading"><h2>Recent orders</h2></div><div className="order-list" aria-busy={ordersLoading}>
    {ordersLoading && <div className="data-state" role="status"><span className="loading-spinner" /> Loading your orders…</div>}
    {ordersError && !ordersLoading && <div className="data-state data-state-error" role="alert"><span>{ordersError}</span><button className="button button-outline" type="button" onClick={() => setRetryCount((count) => count + 1)}>Try again</button></div>}
    {!ordersLoading && !ordersError && orders.map((order) => <div className="order-card" key={order.code}><div className="order-thumb"><Package size={21} /></div><div className="order-summary"><b>{order.items.map((item) => item.name).join(', ')}</b><span>{order.code} <i /> {new Date(order.createdAt).toLocaleDateString()}</span></div><span className={`status-chip ${order.status === 'delivered' ? 'status-done' : 'status-way'}`}>{order.status.replaceAll('_', ' ')}</span><b>{formatPrice(order.total)}</b></div>)}
    {!ordersLoading && !ordersError && !orders.length && <p className="empty-search">{token ? 'No orders yet.' : 'Sign in to see and track your orders.'}</p>}
  </div><div className="reward-callout"><span><Sparkles size={18} /></span><div><b>Your deliveries bring a little surprise.</b><p>Eligible OTP-verified deliveries can earn cashback in your wallet.</p></div><ArrowRight size={17} /></div></section>;
}

function WalletView({ token, onNotify, onSignIn }) {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  useEffect(() => {
    if (!token) {
      setAccount(null);
      setLoading(false);
      setError('');
      return undefined;
    }
    let active = true;
    setLoading(true);
    setError('');
    apiRequest('/auth/me', { token })
      .then((result) => { if (active) setAccount(result); })
      .catch((requestError) => {
        if (active) {
          setAccount(null);
          setError(requestError.message);
          onNotify(requestError.message);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, retryCount]);
  const walletUser = account?.user;
  return <section className="portal-page"><div className="eyebrow"><span /> YOUR LITTLE CORNER</div><h1>Your <em>wallet.</em></h1><p className="portal-lead">A little thank-you for shopping thoughtfully.</p>
    {loading && <div className="data-state" role="status"><span className="loading-spinner" /> Loading your wallet…</div>}
    {error && !loading && <div className="data-state data-state-error" role="alert"><span>{error}</span><button className="button button-outline" type="button" onClick={() => setRetryCount((count) => count + 1)}>Try again</button></div>}
    <div className="wallet-layout" aria-busy={loading}><div className="wallet-card"><span><Wallet size={17} /> BAZARMAX WALLET</span><small>AVAILABLE BALANCE</small><strong>{formatPrice(walletUser?.walletBalance || 0)}<span>.00</span></strong><div><span>••••  ••••  ••••  2048</span><span><Sparkles size={14} /> Cashback rewards</span></div></div><div className="wallet-note"><ShieldCheck size={20} /><b>Safe, secure, yours.</b><p>Your wallet balance reflects confirmed delivery rewards.</p>{!token && <button className="text-link" onClick={onSignIn}>Sign in to view your wallet <ArrowRight size={14} /></button>}</div></div><div className="portal-heading"><h2>Recent activity</h2></div><div className="transaction-list" aria-busy={loading}>{loading && <div className="data-state" role="status"><span className="loading-spinner" /> Loading activity…</div>}{!loading && !error && (account?.transactions || []).map((transaction) => <div key={transaction._id}><span className={`transaction-mark ${transaction.type === 'cashback' ? 'earned' : 'spent'}`}><Sparkles size={15} /></span><span><b>{transaction.description}</b><small>{new Date(transaction.createdAt).toLocaleDateString()}</small></span><strong>{transaction.type === 'cashback' ? '+' : '−'} {formatPrice(transaction.amount)}</strong></div>)}{token && !loading && !error && !account?.transactions?.length && <p className="empty-search">Your wallet activity will appear here.</p>}</div></section>;
}

function AdminView({
  products: catalog, token, authorizedAdminKey, onAdminAuthorized, onOpenCarouselManager,
  onOpen, onNotify, onProductSaved,
}) {
  const [tab, setTab] = useState('Overview');
  const [adminKey, setAdminKey] = useState('');
  const [authorizedKey, setAuthorizedKey] = useState(authorizedAdminKey);
  const [analytics, setAnalytics] = useState(null);
  const [adminProducts, setAdminProducts] = useState(catalog);
  const [adminOrders, setAdminOrders] = useState([]);
  const [categorySchemas, setCategorySchemas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [deliveryOtps, setDeliveryOtps] = useState({});
  const [analyticsProduct, setAnalyticsProduct] = useState(null);
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [manageSchemas, setManageSchemas] = useState(false);
  const request = (path, options = {}) => apiRequest(path, { ...options, adminKey: authorizedKey });
  const loadAdminData = async (key) => {
    setLoading(true);
    setLoadError('');
    try {
      const [stats, listing, orders, schemas] = await Promise.all([
        apiRequest('/admin/analytics', { adminKey: key }),
        apiRequest('/admin/products', { adminKey: key }),
        apiRequest('/admin/orders', { adminKey: key }),
        apiRequest('/admin/category-schemas', { adminKey: key }),
      ]);
      setAuthorizedKey(key);
      onAdminAuthorized(key);
      setAnalytics(stats);
      setAdminProducts(listing.items.map(productFromApi));
      setAdminOrders(orders.orders);
      setCategorySchemas(schemas.schemas);
    } catch (error) {
      setLoadError(error.message);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  const patchProduct = async (product, changes) => {
    try {
      const { product: updated } = await request(`/admin/products/${product.id}`, { method: 'PATCH', body: JSON.stringify(changes) });
      setAdminProducts((current) => current.map((item) => item.id === product.id ? productFromApi(updated) : item));
      onProductSaved(updated, false, product);
      onNotify(`${product.name} updated.`);
    } catch (error) { onNotify(error.message); }
  };
  const uploadImage = async (file) => {
    const result = await uploadAdminImage(file, authorizedKey);
    onNotify('Optimized WebP image uploaded to Cloudinary.');
    return result.url;
  };
  const saveProduct = async (payload, productToEdit) => {
    try {
      const { product } = productToEdit
        ? await request(`/admin/products/${productToEdit.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : await request('/admin/products', { method: 'POST', body: JSON.stringify(payload) });
      const normalized = productFromApi(product);
      setAdminProducts((current) => productToEdit
        ? current.map((item) => item.id === productToEdit.id ? normalized : item)
        : [normalized, ...current.filter((item) => item.id !== normalized.id)]);
      setAddProductOpen(false);
      setEditingProduct(null);
      onProductSaved(product, !productToEdit, productToEdit);
      onNotify(productToEdit ? `${product.name} saved.` : 'Product created.');
    } catch (error) {
      onNotify(error.message);
      throw error;
    }
  };
  const deleteProduct = async (product) => {
    if (!window.confirm(`Permanently delete ${product.name}?`)) return;
    try {
      await request(`/admin/products/${product.id}`, { method: 'DELETE' });
      setAdminProducts((current) => current.filter((entry) => entry.id !== product.id));
      onNotify('Product deleted.');
    } catch (error) { onNotify(error.message); }
  };
  const saveCategorySchema = async (schema) => {
    const { schema: saved } = await request('/admin/category-schemas', {
      method: 'PUT',
      body: JSON.stringify(schema),
    });
    setCategorySchemas((current) => [...current.filter((entry) => entry.category !== saved.category), saved]
      .sort((a, b) => a.category.localeCompare(b.category)));
    onNotify(`${saved.category} specifications saved.`);
  };
  const deleteCategorySchema = async (categoryName) => {
    await request(`/admin/category-schemas/${encodeURIComponent(categoryName)}`, { method: 'DELETE' });
    setCategorySchemas((current) => current.filter((entry) => entry.category !== categoryName));
    onNotify(`${categoryName} specification schema deleted.`);
  };
  const verifyDelivery = async (order) => {
    try {
      const { cashback } = await request(`/orders/${encodeURIComponent(order.code)}/verify-delivery`, {
        method: 'POST',
        body: JSON.stringify({ otp: deliveryOtps[order.code] || '' }),
      });
      onNotify(`Delivery verified. ৳${cashback.toLocaleString()} cashback credited.`);
      await loadAdminData(authorizedKey);
    } catch (error) { onNotify(error.message); }
  };
  useEffect(() => {
    if (!authorizedKey) setAdminProducts(catalog);
  }, [authorizedKey, catalog]);
  useEffect(() => {
    if (authorizedAdminKey && authorizedAdminKey !== authorizedKey) setAuthorizedKey(authorizedAdminKey);
  }, [authorizedAdminKey, authorizedKey]);
  useEffect(() => {
    if (authorizedKey && !analytics) loadAdminData(authorizedKey).catch((error) => onNotify(error.message));
  }, [authorizedKey]);
  useEffect(() => {
    if (!authorizedKey) return undefined;
    const timer = setInterval(() => loadAdminData(authorizedKey).catch((error) => onNotify(error.message)), 30000);
    return () => clearInterval(timer);
  }, [authorizedKey]);
  const chartData = analytics?.dailyRevenue?.map(({ _id, revenue }) => ({ day: _id.slice(5), sales: revenue })) || [];
  return <section className="admin-page"><div className="admin-top"><div><div className="eyebrow"><span /> THE BACKSTAGE</div><h1>Admin <em>studio.</em></h1></div><button className="button button-outline" onClick={onOpenCarouselManager}><Sparkles size={15} /> Carousel manager</button></div>{!authorizedKey ? <><form className="admin-access" onSubmit={(event) => { event.preventDefault(); loadAdminData(adminKey).catch((error) => onNotify(error.message)); }}><label>Admin API key<input type="password" autoComplete="current-password" value={adminKey} onChange={(event) => setAdminKey(event.target.value)} required /></label><button className="button button-dark" disabled={loading}>{loading ? 'Connecting…' : <>Open admin studio <ArrowRight size={14} /></>}</button></form>{loadError && <div className="data-state data-state-error" role="alert"><span>{loadError}</span><button className="button button-outline" type="button" disabled={loading} onClick={() => loadAdminData(adminKey).catch((error) => onNotify(error.message))}>{loading ? 'Retrying…' : 'Try again'}</button></div>}</> : <><div className="admin-tabs">{['Overview','Products','Orders'].map((item) => <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item}</button>)}<span><span className="live-dot" /> CONNECTED</span></div>
    {loading && !analytics && <div className="data-state" role="status"><span className="loading-spinner" /> Loading admin data…</div>}
    {loadError && <div className="data-state data-state-error" role="alert"><span>{loadError}</span><button className="button button-outline" type="button" disabled={loading} onClick={() => loadAdminData(authorizedKey).catch((error) => onNotify(error.message))}>{loading ? 'Retrying…' : 'Try again'}</button></div>}
    {tab === 'Overview' && analytics && <><div className="metric-grid"><Metric label="Sales today" value={formatPrice(analytics.todaySales)} change="paid orders" icon={Wallet} /><Metric label="Revenue this month" value={formatPrice(analytics.monthlyRevenue)} change="paid orders" icon={ArrowUpRight} /><Metric label="Orders this month" value={analytics.monthlyOrderVolume.toLocaleString()} change="all statuses" icon={Package} /><Metric label="Active products" value={adminProducts.filter((product) => product.visible).length.toLocaleString()} change="visible now" icon={Sparkles} /></div><div className="analytics-grid"><div className="chart-card"><div className="chart-heading"><div><span>REVENUE OVERVIEW</span><h3>Last 30 days</h3></div></div><div className="chart-legend"><i /> Sales <strong>{formatPrice(analytics.monthlyRevenue)}</strong><span>verified paid orders</span></div><div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 10, right: 3, left: -25, bottom: 0 }}><defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#64896d" stopOpacity={0.19} /><stop offset="95%" stopColor="#64896d" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#e9ede8" strokeDasharray="3 5" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#9aa39a', fontSize: 11 }} /><Tooltip formatter={(value) => [formatPrice(value), 'Revenue']} /><Area type="monotone" dataKey="sales" stroke="#64896d" strokeWidth={2.6} fill="url(#salesFill)" /></AreaChart></ResponsiveContainer></div></div><div className="top-products"><div className="chart-heading"><div><span>PRODUCT SPOTLIGHT</span><h3>Top sellers</h3></div><button onClick={() => setTab('Products')}>See all <ArrowRight size={13} /></button></div>{analytics.topProducts.map((item, index) => { const product = adminProducts.find((entry) => entry.id === item._id); return <button className="spotlight-row" key={item._id} onClick={async () => { try {     const growth = await request(`/admin/products/${item._id}/analytics`); setAnalyticsProduct({ ...productFromApi(growth.product), sold: growth.totalUnitsSold, stock: growth.inventory, interestHistory: growth.interest.map((point) => ({ day: point._id.slice(5), interest: point.views })) }); } catch (error) { onNotify(error.message); } }}><span className="spotlight-rank">0{index + 1}</span><img src={product?.image || ''} alt="" /><span><b>{item.name}</b><small>{item.unitsSold} sold · {item.stock} in stock</small></span><strong>{item.unitsSold}<ArrowUpRight size={12} /></strong></button>; })}</div></div>{analyticsProduct && <ProductGrowth product={analyticsProduct} onClose={() => setAnalyticsProduct(null)} />}<div className="admin-footnote"><ShieldCheck size={15} /> Analytics reflect orders recorded in the database.</div></>}
    {tab === 'Products' && <div className="inventory-card">
      <div className="inventory-heading">
        <div><h3>Your lovely inventory</h3><span>Changes are saved directly to the catalog.</span></div>
        <div className="inventory-heading-actions">
          <button className="button button-outline" onClick={() => setManageSchemas((open) => !open)}><SlidersHorizontal size={14} /> Category specs</button>
          <button className="button button-outline" onClick={() => { setEditingProduct(null); setAddProductOpen((open) => !open); }}><Plus size={14} /> Add product</button>
        </div>
      </div>
      {manageSchemas && <CategorySchemaManager schemas={categorySchemas} onSave={saveCategorySchema} onDelete={deleteCategorySchema} onClose={() => setManageSchemas(false)} />}
      {(addProductOpen || editingProduct) && <AdminProductForm
        key={editingProduct?.id || 'new-product'}
        product={editingProduct}
        categorySchemas={categorySchemas}
        onUploadImage={uploadImage}
        onCancel={() => { setAddProductOpen(false); setEditingProduct(null); }}
        onSave={(payload) => saveProduct(payload, editingProduct)}
      />}
      <div className="inventory-table">
        <div className="inventory-row inventory-labels"><span>PRODUCT</span><span>PRICE</span><span>STOCK</span><span>UNITS SOLD</span><span>VISIBILITY</span></div>
        {adminProducts.map((product) => <div className="inventory-row" key={product.id}>
          <button className="inventory-product" onClick={() => onOpen(product)}><img src={product.image} alt="" /><span><b>{product.name}</b><small>{product.category}</small></span></button>
          <label className="inventory-edit"><span className="sr-only">Price for {product.name}</span><input type="number" min="1" defaultValue={product.price} onBlur={(event) => { const price = Number(event.target.value); if (price > 0 && price !== product.price) patchProduct(product, { price }); }} /><small>৳</small></label>
          <label className="inventory-edit"><span className="sr-only">Stock for {product.name}</span><input type="number" min="0" defaultValue={product.stock} onBlur={(event) => { const stock = Number(event.target.value); if (stock >= 0 && stock !== product.stock) patchProduct(product, { stock }); }} /><small>units</small></label>
          <span>{product.sold}<small>total sold</small></span>
          <div className="inventory-actions">
            <button className="sale-toggle" onClick={() => { setAddProductOpen(false); setEditingProduct(product); }}>Edit details</button>
            <button className={product.visible === false ? 'visibility-toggle off' : 'visibility-toggle'} onClick={() => patchProduct(product, { visible: product.visible === false })}><i />{product.visible === false ? 'Hidden' : 'Visible'}</button>
            <button className="sale-toggle" onClick={() => { const startsAt = new Date(); const endsAt = new Date(Date.now() + 60 * 60 * 1000); const active = !product.flashSale?.active; const price = Math.max(1, Math.floor(product.price * 0.9)); patchProduct(product, { flashSale: { active, price, startsAt, endsAt } }); }}>{product.flashSale?.active ? 'Pause sale' : 'Flash sale'}</button>
            <button className="sale-toggle" onClick={() => deleteProduct(product)}>Delete</button>
          </div>
        </div>)}
      </div>
    </div>}
    {tab === 'Orders' && <div className="inventory-card order-admin"><div className="inventory-heading"><div><h3>Orders coming through</h3><span>Delivery completion remains OTP protected.</span></div></div>{adminOrders.map((order) => <div className="admin-order-row" key={order.code}><b>{order.code}</b><span>{formatPrice(order.total)}</span><select aria-label={`Update status for ${order.code}`} value={order.status} onChange={(event) => request(`/admin/orders/${order.code}`, { method: 'PATCH', body: JSON.stringify({ status: event.target.value }) }).then(() => { onNotify(`${order.code} updated.`); loadAdminData(authorizedKey).catch((error) => onNotify(error.message)); }).catch((error) => onNotify(error.message))}><option value="processing">Processing</option><option value="shipped">Shipped</option><option value="out_for_delivery">Out for delivery</option><option value="cancelled">Cancelled</option><option value="delivered" disabled>Delivered (OTP)</option></select><select aria-label={`Payment status for ${order.code}`} value={order.paymentStatus} onChange={(event) => request(`/admin/orders/${order.code}`, { method: 'PATCH', body: JSON.stringify({ paymentStatus: event.target.value }) }).then(() => { onNotify(`${order.code} payment status updated.`); loadAdminData(authorizedKey).catch((error) => onNotify(error.message)); }).catch((error) => onNotify(error.message))}><option value="pending">Payment pending</option><option value="paid">Verified paid</option><option value="failed">Payment failed</option><option value="refunded" disabled>Refunded</option></select>{order.status === 'out_for_delivery' && <div className="delivery-verify"><input inputMode="numeric" maxLength="6" placeholder="6-digit OTP" aria-label={`Delivery OTP for ${order.code}`} value={deliveryOtps[order.code] || ''} onChange={(event) => setDeliveryOtps((state) => ({ ...state, [order.code]: event.target.value.replace(/\D/g, '').slice(0, 6) }))} /><button className="button button-dark" onClick={() => verifyDelivery(order)}>Verify delivery</button></div>}</div>)}</div>}
    </>}
  </section>;
}

function CategorySchemaManager({ schemas, onSave, onDelete, onClose }) {
  const [category, setCategory] = useState('');
  const [fields, setFields] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const selectSchema = (schema) => {
    setCategory(schema.category);
    setFields(schema.fields.map((field) => ({ ...field, options: (field.options || []).join(', ') })));
    setError('');
  };
  const updateField = (index, key, value) => setFields((current) => current.map((field, fieldIndex) => (
    fieldIndex === index ? { ...field, [key]: value } : field
  )));
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSave({
        category: category.trim(),
        fields: fields.map((field) => ({
          key: field.key.trim().toLowerCase(),
          label: field.label.trim(),
          type: field.type,
          required: Boolean(field.required),
          ...(field.type === 'select' ? { options: field.options.split(',').map((option) => option.trim()).filter(Boolean) } : {}),
        })),
      });
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };
  return <section className="category-schema-manager">
    <div className="category-schema-heading"><div><b>Category-specific product specifications</b><small>Define size, color, material, and technical attributes for each category.</small></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close schema editor"><X size={16} /></button></div>
    <div className="category-schema-saved">{schemas.map((schema) => <div key={schema.category}><button type="button" onClick={() => selectSchema(schema)}>{schema.category} <small>{schema.fields.length} fields</small></button><button type="button" className="text-link" onClick={() => onDelete(schema.category).catch((deleteError) => setError(deleteError.message))}>Delete</button></div>)}</div>
    <form onSubmit={submit}>
      <label>Category name<input value={category} onChange={(event) => setCategory(event.target.value)} required maxLength={80} placeholder="e.g. Fashion or Electronics" /></label>
      {fields.map((field, index) => <div className="category-schema-field" key={`${index}-${field.key}`}>
        <label>Field key<input value={field.key} onChange={(event) => updateField(index, 'key', event.target.value)} required pattern="[a-z][a-z0-9_]*" placeholder="screen_size" /></label>
        <label>Display label<input value={field.label} onChange={(event) => updateField(index, 'label', event.target.value)} required placeholder="Screen size" /></label>
        <label>Type<select value={field.type} onChange={(event) => updateField(index, 'type', event.target.value)}><option value="text">Text</option><option value="number">Number</option><option value="select">Options</option></select></label>
        {field.type === 'select' && <label>Options, comma-separated<input value={field.options} onChange={(event) => updateField(index, 'options', event.target.value)} required placeholder="S, M, L, XL" /></label>}
        <label className="category-schema-required"><input type="checkbox" checked={Boolean(field.required)} onChange={(event) => updateField(index, 'required', event.target.checked)} /> Required</label>
        <button type="button" className="icon-button" onClick={() => setFields((current) => current.filter((_, fieldIndex) => fieldIndex !== index))} aria-label="Remove specification field"><X size={15} /></button>
      </div>)}
      <div className="category-schema-actions"><button type="button" className="button button-outline" onClick={() => setFields((current) => [...current, { key: '', label: '', type: 'text', options: '', required: false }])}><Plus size={14} /> Add specification</button><button type="submit" className="button button-dark" disabled={saving}>{saving ? 'Saving…' : 'Save category schema'}</button></div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  </section>;
}

function AdminProductForm({ product, categorySchemas, onUploadImage, onCancel, onSave }) {
  const initialMedia = product ? productMediaFrom(product) : [];
  const [fields, setFields] = useState({
    name: product?.name || '',
    slug: product?.slug || '',
    description: product?.description || '',
    category: product?.category || '',
    price: product ? String(product.price) : '',
    stock: product ? String(product.stock) : '0',
    visible: product?.visible !== false,
    originalPrice: product?.originalPrice ?? product?.compareAtPrice ?? product?.oldPrice ?? '',
    discountPercent: product?.discountPercent ?? '',
  });
  const [media, setMedia] = useState(initialMedia);
  const [attributes, setAttributes] = useState(product?.attributes || {});
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState(product?.videoUrl || initialMedia.find((item) => item.type === 'video')?.url || '');
  const [pricingMode, setPricingMode] = useState(
    Number(product?.originalPrice || product?.compareAtPrice || product?.oldPrice) > Number(product?.price)
      ? 'original'
      : 'percent',
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const images = media.filter((item) => item.type === 'image');
  const galleryVideo = media.find((item) => item.type === 'video');
  const currentPrice = Number(fields.price);
  const enteredPercent = Number(fields.discountPercent);
  const originalPrice = pricingMode === 'percent'
    ? enteredPercent > 0 && enteredPercent < 100 && currentPrice > 0
      ? Math.round(currentPrice / (1 - enteredPercent / 100))
      : 0
    : Number(fields.originalPrice);
  const previewDiscount = originalPrice > currentPrice && currentPrice > 0
    ? Math.round((1 - currentPrice / originalPrice) * 100)
    : 0;
  const activeCategorySchema = categorySchemas.find((schema) => schema.category.toLowerCase() === fields.category.trim().toLowerCase());

  const updateField = (key, value) => setFields((current) => ({ ...current, [key]: value }));
  const addImage = (url) => {
    setMedia((current) => current.some((item) => item.type === 'image' && item.url === url)
      ? current
      : [...current, { type: 'image', url }]);
  };
  const addImageUrl = () => {
    setError('');
    if (images.length >= 20) {
      setError('A product gallery can contain up to 20 images.');
      return;
    }
    try {
      const parsed = new URL(imageUrl.trim());
      if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com'
        || !parsed.pathname.includes('/image/upload/') || !parsed.pathname.toLowerCase().endsWith('.webp')) {
        throw new Error('Use an HTTPS Cloudinary WebP image URL.');
      }
      addImage(parsed.href);
      setImageUrl('');
    } catch (validationError) {
      setError(validationError.message || 'Enter a valid Cloudinary WebP URL.');
    }
  };
  const uploadImages = async (event) => {
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (!files.length) return;
    setError('');
    const remainingSlots = Math.max(0, 20 - images.length);
    if (!remainingSlots) {
      setError('A product gallery can contain up to 20 images.');
      return;
    }
    if (files.length > remainingSlots) setError(`Only ${remainingSlots} more image${remainingSlots === 1 ? '' : 's'} can be added.`);
    const filesToUpload = files.slice(0, remainingSlots);
    setUploading(true);
    try {
      for (const file of filesToUpload) {
        const uploadedUrl = await onUploadImage(file);
        addImage(uploadedUrl);
      }
    } catch (uploadError) {
      setError(uploadError.message);
    } finally {
      setUploading(false);
    }
  };
  const addVideo = () => {
    setError('');
    try {
      const parsed = new URL(videoUrl.trim());
      if (parsed.protocol !== 'https:') throw new Error('Product video links must use HTTPS.');
      const url = parsed.href;
      setMedia((current) => {
        const existingIndex = current.findIndex((item) => item.type === 'video');
        const nextVideo = { type: 'video', url, poster: current.find((item) => item.type === 'image')?.url };
        if (existingIndex < 0) return [...current, nextVideo];
        return current.map((item, index) => index === existingIndex ? { ...item, ...nextVideo } : item);
      });
      setVideoUrl(url);
    } catch (validationError) {
      setError(validationError.message || 'Enter a valid HTTPS video URL.');
    }
  };
  const removeVideo = () => {
    setVideoUrl('');
    setMedia((current) => current.filter((item) => item.type !== 'video'));
  };
  const moveMedia = (index, offset) => {
    setMedia((current) => {
      const target = index + offset;
      if (target < 0 || target >= current.length) return current;
      const reordered = [...current];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered;
    });
  };
  const removeMedia = (index) => {
    const item = media[index];
    setMedia((current) => current.filter((_, itemIndex) => itemIndex !== index));
    if (item?.type === 'video' && item.url === videoUrl) setVideoUrl('');
  };
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!images.length) {
      setError('Add at least one Cloudinary WebP product image.');
      return;
    }
    if (pricingMode === 'percent' && fields.discountPercent !== ''
      && (!Number.isInteger(enteredPercent) || enteredPercent < 0 || enteredPercent > 99)) {
      setError('Discount must be a whole percentage from 0 to 99.');
      return;
    }
    const price = Number(fields.price);
    let submittedMedia = media;
    let submittedVideoUrl = null;
    if (videoUrl.trim()) {
      try {
        const parsedVideo = new URL(videoUrl.trim());
        if (parsedVideo.protocol !== 'https:') throw new Error('Product video links must use HTTPS.');
        submittedVideoUrl = parsedVideo.href;
        const videoIndex = submittedMedia.findIndex((item) => item.type === 'video');
        const videoItem = { type: 'video', url: submittedVideoUrl, poster: images[0]?.url };
        submittedMedia = videoIndex < 0
          ? [...submittedMedia, videoItem]
          : submittedMedia.map((item, index) => index === videoIndex ? { ...item, ...videoItem } : item);
      } catch (validationError) {
        setError(validationError.message || 'Enter a valid HTTPS video URL.');
        return;
      }
    } else {
      submittedMedia = submittedMedia.filter((item) => item.type !== 'video');
    }
    const payload = {
      name: fields.name.trim(),
      slug: fields.slug.trim(),
      description: fields.description.trim(),
      category: fields.category.trim(),
      attributes: activeCategorySchema
        ? Object.fromEntries(activeCategorySchema.fields
          .filter((field) => attributes[field.key] !== '' && attributes[field.key] != null)
          .map((field) => [field.key, field.type === 'number' ? Number(attributes[field.key]) : attributes[field.key]]))
        : attributes,
      price,
      stock: Number(fields.stock),
      visible: fields.visible,
      images: images.map((item) => item.url),
      media: submittedMedia,
      videoUrl: submittedVideoUrl,
    };
    if (pricingMode === 'percent') {
      const percent = Number(fields.discountPercent);
      if (percent > 0) payload.discountPercent = percent;
      else if (product) {
        payload.originalPrice = null;
        payload.compareAtPrice = null;
        payload.discountPercent = 0;
      }
    } else if (Number(fields.originalPrice) > price) {
      payload.originalPrice = Number(fields.originalPrice);
      payload.compareAtPrice = Number(fields.originalPrice);
    } else if (product) {
      payload.originalPrice = null;
      payload.compareAtPrice = null;
      payload.discountPercent = 0;
    }
    setSaving(true);
    try {
      await onSave(payload);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return <form className="product-create-form product-editor" onSubmit={submit}>
    <div className="product-editor-heading">
      <div><h4>{product ? `Edit ${product.name}` : 'Create a product'}</h4><span>Images are optimized to WebP in Cloudinary. All prices are in BDT.</span></div>
      <button className="icon-button" type="button" onClick={onCancel} aria-label="Close product editor"><X size={17} /></button>
    </div>
    <label>Product name<input value={fields.name} onChange={(event) => updateField('name', event.target.value)} required maxLength={160} /></label>
    <label>URL slug<input value={fields.slug} onChange={(event) => updateField('slug', event.target.value)} required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={180} /></label>
    <label>Category<input value={fields.category} onChange={(event) => updateField('category', event.target.value)} required maxLength={80} /></label>
    {activeCategorySchema?.fields.map((field) => <label key={field.key}>{field.label}{field.type === 'select'
      ? <select value={attributes[field.key] ?? ''} required={field.required} onChange={(event) => setAttributes((current) => ({ ...current, [field.key]: event.target.value }))}><option value="">Choose…</option>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select>
      : <input type={field.type === 'number' ? 'number' : 'text'} value={attributes[field.key] ?? ''} required={field.required} onChange={(event) => setAttributes((current) => ({ ...current, [field.key]: event.target.value }))} />}</label>)}
    <label>Price (BDT)<input type="number" min="1" step="1" value={fields.price} onChange={(event) => updateField('price', event.target.value)} required /></label>
    <label>Stock<input type="number" min="0" step="1" value={fields.stock} onChange={(event) => updateField('stock', event.target.value)} required /></label>
    <label className="product-description-field">Description<textarea value={fields.description} onChange={(event) => updateField('description', event.target.value)} maxLength={5000} /></label>
    <fieldset className="admin-media-fieldset">
      <legend>Product gallery</legend>
      <label className="admin-file-input">Upload images to Cloudinary<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={uploadImages} disabled={uploading} /></label>
      <div className="admin-url-add">
        <input type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://res.cloudinary.com/…/image/upload/…webp" aria-label="Cloudinary WebP image URL" />
        <button className="button button-outline" type="button" onClick={addImageUrl}>Add image</button>
      </div>
      {uploading && <span className="upload-confirm"><span className="loading-dot" /> Uploading images…</span>}
      <ol className="admin-media-list">
        {media.map((item, index) => <li key={`${item.type}:${item.url}`}>
          <span className="admin-media-preview">{item.type === 'image' ? <img src={item.url} alt="" /> : <span><Video size={18} /><small>Video</small></span>}</span>
          <span className="admin-media-copy"><b>{item.type === 'image' ? 'Product image' : 'Product video'}</b><small>{item.url}</small></span>
          <span className="admin-media-actions">
            <button type="button" className="icon-button" disabled={index === 0} onClick={() => moveMedia(index, -1)} aria-label={`Move media ${index + 1} up`}><ChevronDown size={15} className="rotate-chevron" /></button>
            <button type="button" className="icon-button" disabled={index === media.length - 1} onClick={() => moveMedia(index, 1)} aria-label={`Move media ${index + 1} down`}><ChevronDown size={15} /></button>
            <button type="button" className="icon-button" disabled={item.type === 'image' && images.length <= 1} onClick={() => removeMedia(index)} aria-label={`Remove media ${index + 1}`}><X size={15} /></button>
          </span>
        </li>)}
      </ol>
      {!media.length && <span className="admin-media-empty">Add a Cloudinary image to create the product gallery.</span>}
    </fieldset>
    <fieldset className="admin-media-fieldset admin-video-fieldset">
      <legend>Optional product video</legend>
      <div className="admin-url-add">
        <input type="url" value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://…/product-demo.mp4" aria-label="HTTPS product video URL" />
        <button className="button button-outline" type="button" onClick={addVideo}>Add / update video</button>
      </div>
      {galleryVideo && <div className="admin-video-preview">
        <video src={galleryVideo.url} poster={galleryVideo.poster || images[0]?.url} controls playsInline muted loop preload="metadata" aria-label="Product video preview" />
        <button className="text-link" type="button" onClick={removeVideo}>Remove video <X size={13} /></button>
      </div>}
      <small className="admin-field-note">Video upload is not enabled on the existing Cloudinary endpoint; paste an HTTPS video URL.</small>
    </fieldset>
    <fieldset className="admin-media-fieldset admin-pricing-fieldset">
      <legend>Discount pricing</legend>
      <div className="admin-pricing-inputs">
        <label>Original / compare-at price (BDT)<input type="number" min="0" step="1" value={fields.originalPrice} onChange={(event) => { setPricingMode('original'); updateField('originalPrice', event.target.value); }} placeholder="Optional" /></label>
        <label>Discount (%)<input type="number" min="0" max="99" step="1" value={fields.discountPercent} onChange={(event) => { setPricingMode('percent'); updateField('discountPercent', event.target.value); }} placeholder="Optional" /></label>
      </div>
      <div className="discount-preview" aria-live="polite">
        {previewDiscount > 0
          ? <><b>{previewDiscount}% off</b><span>{formatPrice(currentPrice)} instead of {formatPrice(originalPrice)}</span></>
          : <span>No discount set</span>}
      </div>
    </fieldset>
    <label className="product-visible-toggle"><input type="checkbox" checked={fields.visible} onChange={(event) => updateField('visible', event.target.checked)} /> Visible in the storefront</label>
    {error && <p className="form-error product-form-error" role="alert">{error}</p>}
    <div className="product-editor-actions">
      <button className="button button-dark" type="submit" disabled={saving || uploading}>{saving ? 'Saving product…' : product ? 'Save product changes' : 'Create product'}</button>
      <button className="button button-outline" type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}

function CarouselManagerPage({
  adminKey, onAdminKeyChange, slides: storefrontSlides, onSaved, onNotify, onUploadImage,
  onBackToStore, onBackToAdmin, categories,
}) {
  const [accessKey, setAccessKey] = useState(adminKey);
  const [slides, setSlides] = useState(storefrontSlides);
  const [loading, setLoading] = useState(Boolean(adminKey));
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!adminKey) {
      setSlides(storefrontSlides);
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    setError('');
    apiRequest('/admin/carousel', { adminKey })
      .then(({ slides: result }) => { if (active) setSlides(carouselSlidesFromApi(result)); })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message);
          onNotify(requestError.message);
          onAdminKeyChange('');
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [adminKey]);

  const updateSlide = (id, changes) => setSlides((current) => current.map((slide) => (
    slide.id === id ? { ...slide, ...changes } : slide
  )));
  const updateAction = (slide, actionType) => updateSlide(slide.id, {
    actionType,
    dealsOnly: actionType === 'deals',
    ...(actionType !== 'category' ? { category: '', actionValue: actionType === 'link' ? slide.actionValue : '' } : {}),
  });
  const moveSlide = (index, direction) => setSlides((current) => {
    const destination = index + direction;
    if (destination < 0 || destination >= current.length) return current;
    const next = [...current];
    [next[index], next[destination]] = [next[destination], next[index]];
    return next;
  });
  const addSlide = () => {
    if (slides.length >= MAX_PROMO_SLIDES) return;
    setSlides((current) => [...current, {
      id: `slide-${Date.now()}`,
      image: '',
      badge: 'নতুন আয়োজন',
      title: 'নতুন প্রচার বার্তা',
      description: 'আপনার প্রচারের বার্তা এখানে লিখুন।',
      showOverlay: true,
      showButton: true,
      showBadge: true,
      active: true,
      ctaLabel: 'এখনই দেখুন',
      actionType: 'shop',
      actionValue: '',
      highlightText: 'বাংলাদেশি প্ল্যাটফর্ম',
      discountPercent: 0,
      dealsOnly: false,
      category: '',
    }]);
  };
  const uploadBackground = async (slideId, file, input) => {
    if (!file) return;
    setUploadingId(slideId);
    setError('');
    try {
      const { url } = await onUploadImage(file);
      updateSlide(slideId, { image: url });
      onNotify('Banner image optimized and uploaded to Cloudinary.');
    } catch (uploadError) {
      setError(uploadError.message);
      onNotify(uploadError.message);
    } finally {
      setUploadingId('');
      input.value = '';
    }
  };
  const saveSlides = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { slides: savedSlides } = await apiRequest('/admin/carousel', {
        method: 'PUT',
        adminKey,
        body: JSON.stringify({ slides }),
      });
      const normalized = carouselSlidesFromApi(savedSlides);
      setSlides(normalized);
      onSaved(normalized);
      onNotify('Homepage carousel saved.');
    } catch (saveError) {
      setError(saveError.message);
      onNotify(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return <section className="carousel-manager-page" aria-labelledby="carousel-manager-title">
    <div className="carousel-manager-top">
      <div>
        <div className="eyebrow"><span /> STORE FRONT · CONTENT</div>
        <h1 id="carousel-manager-title">Carousel <em>manager.</em></h1>
        <p>বাংলা প্রচার বার্তা, ব্যানার এবং হোমপেজের স্লাইড এক জায়গা থেকে সাজান।</p>
      </div>
      <div className="carousel-manager-nav">
        <button className="button button-outline" type="button" onClick={onBackToStore}><ArrowRight className="back-arrow" size={15} /> Back to Storefront</button>
        <button className="button button-dark" type="button" onClick={onBackToAdmin}><LayoutDashboard size={15} /> Back to Admin</button>
      </div>
    </div>
    {!adminKey ? <form className="carousel-access-card" onSubmit={(event) => {
      event.preventDefault();
      setError('');
      onAdminKeyChange(accessKey.trim());
      setLoading(true);
    }}>
      <span className="carousel-access-icon"><ShieldCheck size={20} /></span>
      <div><h2>Admin access required</h2><p>Use your existing Admin API key to manage homepage slides.</p></div>
      <label>Admin API key<input type="password" autoComplete="current-password" value={accessKey} onChange={(event) => setAccessKey(event.target.value)} required /></label>
      <button className="button button-dark" type="submit" disabled={loading}>{loading ? 'Checking access…' : 'Open carousel editor'} <ArrowRight size={15} /></button>
    </form> : loading ? <div className="carousel-manager-loading"><span className="loading-dot" /> Loading saved slides…</div> : <form className="carousel-manager-form" onSubmit={saveSlides}>
      <div className="carousel-manager-summary">
        <div><b>{slides.length} / {MAX_PROMO_SLIDES}</b><span>slides · <b>{slides.filter((slide) => slide.active).length}</b> active on storefront</span></div>
        <button className="button button-outline" type="button" onClick={addSlide} disabled={slides.length >= MAX_PROMO_SLIDES}><Plus size={15} /> Add slide</button>
      </div>
      {slides.map((slide, index) => <article className={`carousel-editor-card ${slide.active ? '' : 'is-inactive'}`} key={slide.id}>
        <div className="carousel-editor-card-heading">
          <div><span className="carousel-slide-number">0{index + 1}</span><div><h2>{slide.title || 'Untitled slide'}</h2><small>{slide.active ? 'Shown on storefront' : 'Saved as inactive'}</small></div></div>
          <div className="carousel-editor-order">
            <button type="button" className="icon-button" aria-label={`Move slide ${index + 1} up`} disabled={index === 0} onClick={() => moveSlide(index, -1)}><ChevronUp size={17} /></button>
            <button type="button" className="icon-button" aria-label={`Move slide ${index + 1} down`} disabled={index === slides.length - 1} onClick={() => moveSlide(index, 1)}><ChevronDown size={17} /></button>
            <button type="button" className="icon-button" aria-label={`Delete slide ${index + 1}`} disabled={slides.length <= 1} onClick={() => setSlides((current) => current.filter((entry) => entry.id !== slide.id))}><X size={16} /></button>
          </div>
        </div>
        <div className="carousel-editor-layout">
          <div className="carousel-editor-fields">
            <label className="carousel-editor-image-field">Background image URL
              <input type="url" value={slide.image} onChange={(event) => updateSlide(slide.id, { image: event.target.value })} placeholder="https://…/banner.webp" />
            </label>
            <label className="admin-file-input carousel-image-upload"><Upload size={15} /> {uploadingId === slide.id ? 'Uploading image…' : 'Upload background to Cloudinary'}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploadingId === slide.id} onChange={(event) => uploadBackground(slide.id, event.target.files?.[0], event.currentTarget)} />
            </label>
            <div className="carousel-editor-toggles">
              <label><input type="checkbox" checked={slide.active} onChange={(event) => updateSlide(slide.id, { active: event.target.checked })} /> Active slide</label>
              <label><input type="checkbox" checked={slide.showOverlay} onChange={(event) => updateSlide(slide.id, { showOverlay: event.target.checked })} /> Text overlay</label>
              <label><input type="checkbox" checked={slide.showButton} onChange={(event) => updateSlide(slide.id, { showButton: event.target.checked })} /> Action button</label>
              <label><input type="checkbox" checked={slide.showBadge} onChange={(event) => updateSlide(slide.id, { showBadge: event.target.checked })} /> Highlight badge</label>
            </div>
            {slide.showOverlay && <>
              <label>Small banner label<input lang="bn" dir="auto" value={slide.badge} onChange={(event) => updateSlide(slide.id, { badge: event.target.value })} maxLength={60} /></label>
              <label>Bengali headline<input lang="bn" dir="auto" value={slide.title} onChange={(event) => updateSlide(slide.id, { title: event.target.value })} maxLength={200} /></label>
              <label>Bengali supporting copy<textarea lang="bn" dir="auto" rows="3" value={slide.description} onChange={(event) => updateSlide(slide.id, { description: event.target.value })} maxLength={500} /></label>
            </>}
            {slide.showButton && <div className="carousel-editor-cta">
              <label>CTA button label<input lang="bn" dir="auto" value={slide.ctaLabel} onChange={(event) => updateSlide(slide.id, { ctaLabel: event.target.value })} maxLength={60} /></label>
              <label>Button action<select value={slide.actionType} onChange={(event) => updateAction(slide, event.target.value)}>
                <option value="shop">Browse all products</option><option value="deals">Show discounted products</option><option value="category">Filter a category</option><option value="link">Open a link</option>
              </select></label>
              {slide.actionType === 'category' && <label>Product category
                <select value={slide.actionValue} onChange={(event) => updateSlide(slide.id, { category: event.target.value, actionValue: event.target.value })} required>
                  {!slide.actionValue && <option value="" disabled>Select a category</option>}
                  {slide.actionValue && !categories.includes(slide.actionValue) && <option value={slide.actionValue}>{slide.actionValue} (existing)</option>}
                  {categories.map((categoryName) => <option key={categoryName} value={categoryName}>{categoryName}</option>)}
                </select>
              </label>}
              {slide.actionType === 'link' && <label>HTTPS URL or local path
                <input value={slide.actionValue} onChange={(event) => updateSlide(slide.id, {
                  actionValue: event.target.value,
                })} placeholder="https://… or /offers" /></label>}
            </div>}
            {slide.showBadge && <label>Right-side highlight badge<input lang="bn" dir="auto" value={slide.highlightText} onChange={(event) => updateSlide(slide.id, { highlightText: event.target.value })} maxLength={70} /></label>}
          </div>
          <div className="carousel-editor-preview-wrap">
            <span className="carousel-preview-label">LIVE PREVIEW</span>
            <div className="carousel-editor-preview" lang="bn" dir="auto">
              {slide.image && <img src={slide.image} alt="" />}
              {slide.showOverlay && <div className="carousel-preview-shade" />}
              {slide.showOverlay && <div className="carousel-preview-copy">
                {slide.badge && <small>{slide.badge}</small>}
                <b>{slide.title || 'আপনার শিরোনাম'}</b>
                <span>{slide.description || 'আপনার প্রচার বার্তা'}</span>
              </div>}
              {slide.showButton && <span className="carousel-preview-button">{slide.ctaLabel || 'এখনই দেখুন'}</span>}
              {slide.showBadge && slide.highlightText && <span className="carousel-preview-highlight">{slide.highlightText}</span>}
            </div>
          </div>
        </div>
      </article>)}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="carousel-manager-savebar">
        <span><ShieldCheck size={15} /> Changes are saved to the storefront configuration.</span>
        <button className="button button-dark" type="submit" disabled={saving || Boolean(uploadingId)}>{saving ? 'Saving slides…' : 'Save carousel'} <Check size={15} /></button>
      </div>
    </form>}
    {error && !adminKey && <p className="form-error carousel-access-error" role="alert">{error}</p>}
  </section>;
}

function Metric({ label, value, change, icon: Icon }) {
  return <div className="metric-card"><div className="metric-head"><span>{label}</span><i><Icon size={16} /></i></div><strong>{value}</strong><div className="metric-foot"><span><ArrowUpRight size={13} /> {change}</span> vs last month</div></div>;
}

function ProductGrowth({ product, onClose }) {
  const interestHistory = product.interestHistory || salesData.map((item, index) => ({
    day: item.day,
    interest: Math.round(100 * (0.72 + index * 0.045)),
  }));
  return <section className="product-growth"><div className="chart-heading"><div><span>PRODUCT-LEVEL GROWTH</span><h3>{product.name}</h3></div><button onClick={onClose}>Close <X size={13} /></button></div><div className="growth-metrics"><div><small>UNITS SOLD</small><b>{product.sold}</b></div><div><small>CUSTOMER INTEREST</small><b className="growth-interest">{product.interest} <ArrowUpRight size={14} /></b></div><div><small>INVENTORY STATUS</small><b className={product.stock < 15 ? 'stock-low' : ''}>{product.stock} <span>in stock</span></b></div></div><div className="growth-chart-heading">CUSTOMER INTEREST TREND · LAST 7 DAYS</div><div className="growth-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={interestHistory} margin={{ top: 7, right: 6, left: -26, bottom: 0 }}><defs><linearGradient id="interestFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#64896d" stopOpacity={0.16} /><stop offset="95%" stopColor="#64896d" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#e9ede8" strokeDasharray="3 5" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#9aa39a', fontSize: 10 }} /><Tooltip formatter={(value) => [`${value}%`, 'Interest index']} /><Area type="monotone" dataKey="interest" stroke="#64896d" strokeWidth={2} fill="url(#interestFill)" /></AreaChart></ResponsiveContainer></div></section>;
}

function CartDrawer({ cart, subtotal, onClose, onQuantity, onCheckout }) {
  return <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}><motion.aside className="cart-drawer" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 28, stiffness: 280 }}><div className="drawer-heading"><div><span className="eyebrow"><span /> YOUR GOOD THINGS</span><h2>Your bag <small>({cart.reduce((sum, item) => sum + item.quantity, 0)})</small></h2></div><button className="icon-button" onClick={onClose} aria-label="Close bag"><X size={20} /></button></div>{cart.length ? <><div className="cart-items">{cart.map((item) => <div className="cart-item" key={item.id}><img src={item.image} alt={item.name} /><div className="cart-item-copy"><small>{item.category}</small><b>{item.name}</b><strong>{formatPrice(item.price)}</strong><div className="quantity-control"><button onClick={() => onQuantity(item.id, -1)} aria-label="Decrease quantity"><Minus size={12} /></button><span>{item.quantity}</span><button onClick={() => onQuantity(item.id, 1)} aria-label="Increase quantity"><Plus size={12} /></button></div></div></div>)}</div>  <div className="checkout-area"><div className="delivery-progress"><Truck size={16} /><span><b>Free delivery</b> across Bangladesh</span></div><div className="subtotal-row"><span>Subtotal</span><b>{formatPrice(subtotal)}</b></div><small className="checkout-note">No delivery charge is added to your order.</small><button className="button button-dark checkout-button" onClick={onCheckout}>Continue to checkout <ArrowRight size={16} /></button><div className="payment-methods"><span>AVAILABLE PAYMENT</span><b>Cash on delivery</b></div></div></> : <div className="cart-empty"><span><ShoppingBag size={24} /></span><h3>Your bag is taking a little nap.</h3><p>Let’s find something worth waking up for.</p><button className="button button-dark" onClick={onClose}>Go find good things <ArrowRight size={14} /></button></div>}</motion.aside></motion.div>;
}

function ProductDetailsPage({ product, products, token, onNotify, onClose, onAdd, isLoved, onLove, onOpen }) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewSent, setReviewSent] = useState(false);
  const [review, setReview] = useState('');
  const [rating, setRating] = useState(5);
  const [reviews, setReviews] = useState([]);
  const [reviewSummary, setReviewSummary] = useState({ count: product.reviews || 0, average: product.rating || 0 });
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState('');
  const [reviewsRetry, setReviewsRetry] = useState(0);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [selectedMediaIndex, setSelectedMediaIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [zoomPosition, setZoomPosition] = useState({ x: 50, y: 50 });
  const [reviewFiles, setReviewFiles] = useState([]);
  const reviewPreviewUrls = useRef(new Set());
  const [categorySchemas, setCategorySchemas] = useState([]);
  const [schemaError, setSchemaError] = useState('');
  const media = productMediaFrom(product);
  const activeMedia = media[selectedMediaIndex];
  const discount = productDiscountPercent(product);
  const recommendations = products.filter((item) => item.id !== product.id && item.category === product.category).slice(0, 4);
  const categorySchema = categorySchemas.find((schema) => schema.category.toLowerCase() === product.category?.toLowerCase());
  const specifications = Object.entries(product.attributes || {}).filter(([, value]) => value !== '' && value != null);

  useEffect(() => {
    let active = true;
    setSelectedMediaIndex(0);
    setReviews([]);
    setReviewsLoading(true);
    setReviewsError('');
    apiRequest(`/products/${encodeURIComponent(product.slug)}/reviews`)
      .then(({ reviews: entries, summary }) => {
        if (active) {
          setReviews(entries);
          setReviewSummary(summary || { count: entries.length, average: 0 });
        }
      })
      .catch((error) => { if (active) setReviewsError(error.message); })
      .finally(() => { if (active) setReviewsLoading(false); });
    apiRequest('/storefront/category-schemas')
      .then(({ schemas }) => { if (active) setCategorySchemas(schemas); })
      .catch((error) => { if (active) setSchemaError(error.message); });
    apiRequest(`/products/${encodeURIComponent(product.slug)}/interest`, { method: 'POST' })
      .catch((error) => { if (active) onNotify(error.message); });
    return () => { active = false; };
  }, [product.slug, reviewsRetry]);

  useEffect(() => () => reviewPreviewUrls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const selectReviewPhotos = (event) => {
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (files.length + reviewFiles.length > 4) {
      onNotify('You can add up to four review photos.');
      return;
    }
    const supported = files.filter((file) => ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)
      && file.size <= 5 * 1024 * 1024);
    if (supported.length !== files.length) onNotify('Each review photo must be an image under 5 MB.');
    setReviewFiles((current) => [...current, ...supported.map((file) => {
      const preview = URL.createObjectURL(file);
      reviewPreviewUrls.current.add(preview);
      return { file, preview };
    })]);
  };

  const submitReview = async (event) => {
    event.preventDefault();
    if (!token) return onNotify('Sign in before writing a review.');
    setReviewSubmitting(true);
    try {
      let photos = [];
      if (reviewFiles.length) {
        const formData = new FormData();
        reviewFiles.forEach(({ file }) => formData.append('images', file));
        const uploaded = await apiRequest(`/products/${encodeURIComponent(product.slug)}/review-media`, {
          method: 'POST',
          token,
          body: formData,
        });
        photos = uploaded.images;
      }
      await apiRequest(`/products/${encodeURIComponent(product.slug)}/reviews`, {
        method: 'POST', token, body: JSON.stringify({ rating, comment: review.trim(), photos }),
      });
      setReviewSent(true);
      setReviewOpen(false);
      setReview('');
      reviewFiles.forEach((file) => {
        URL.revokeObjectURL(file.preview);
        reviewPreviewUrls.current.delete(file.preview);
      });
      setReviewFiles([]);
    } catch (error) { onNotify(error.message); }
    finally { setReviewSubmitting(false); }
  };
  return <section className="pdp-page">
    <div className="pdp-breadcrumb"><button onClick={onClose}>Shop</button><ChevronRight size={13} /><span>{product.category}</span><ChevronRight size={13} /><b>{product.name}</b></div>
    <div className="pdp-main">
      <div className="pdp-gallery">
        <div className={`pdp-image-stage${zoomed && activeMedia?.type === 'image' ? ' is-zoomed' : ''}`}
          onMouseMove={(event) => {
            if (!zoomed) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            setZoomPosition({ x: ((event.clientX - bounds.left) / bounds.width) * 100, y: ((event.clientY - bounds.top) / bounds.height) * 100 });
          }}
          onMouseLeave={() => setZoomPosition({ x: 50, y: 50 })}>
          {activeMedia?.type === 'video'
            ? <video key={activeMedia.url} src={activeMedia.url} poster={activeMedia.poster || product.image || undefined} playsInline controls preload="metadata" aria-label={`${product.name} product video`} />
            : activeMedia?.type === 'image'
              ? <img src={activeMedia.url} alt={product.name} style={zoomed ? { transformOrigin: `${zoomPosition.x}% ${zoomPosition.y}%` } : undefined} onClick={() => setZoomed((value) => !value)} />
              : <div className="media-placeholder"><Package size={28} /><span>Product photo unavailable</span></div>}
          {activeMedia?.type === 'image' && <button className="pdp-zoom-toggle" onClick={() => setZoomed((value) => !value)} aria-label={zoomed ? 'Disable image zoom' : 'Enable image zoom'}>{zoomed ? <ZoomOut size={17} /> : <ZoomIn size={17} />}</button>}
          {discount > 0 && <span className="pdp-image-discount">{discount}% OFF</span>}
        </div>
        {media.length > 1 && <div className="gallery-thumbnails">{media.map((item, index) => <button key={`${item.type}:${item.url}`} className={selectedMediaIndex === index ? 'active' : ''} onClick={() => { setSelectedMediaIndex(index); setZoomed(false); }} aria-label={`View product ${item.type} ${index + 1}`}>
          {item.type === 'image' ? <img src={item.url} alt="" /> : <span className="gallery-video-thumb"><Video size={18} /><small>Video</small></span>}
        </button>)}</div>}
        <p className="pdp-zoom-hint"><ZoomIn size={13} /> Select the image or use zoom to inspect details</p>
      </div>
      <div className="pdp-buy-panel">
        <div className="eyebrow"><span /> {product.category?.toUpperCase()}</div>
        <h1>{product.name}</h1>
        <button className="pdp-rating-link" onClick={() => document.getElementById('pdp-reviews')?.scrollIntoView({ behavior: 'smooth' })}>
          <span>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={14} fill={index < Math.round(reviewSummary.average || 0) ? 'currentColor' : 'none'} />)}</span>
          <b>{Number(reviewSummary.average || 0).toFixed(1)}</b><u>{reviewSummary.count || 0} reviews</u>
        </button>
        <div className="pdp-pricing"><strong>{formatPrice(product.price)}</strong>{product.originalPrice > product.price && <><del>{formatPrice(product.originalPrice)}</del><span>{discount}% OFF</span></>}</div>
        <p className="pdp-description">{product.description?.trim() || 'Product details are not available.'}</p>
        <div className="pdp-stock-row"><span>Availability</span><b className={product.stock < 15 ? 'stock-low' : ''}>{product.stock > 0 ? (product.stock < 15 ? `Only ${product.stock} left` : 'In stock') : 'Out of stock'}</b></div>
        <div className="pdp-delivery-card"><div><Truck size={18} /><span><b>Delivery across Bangladesh</b><small>Delivery charge: ৳0 currently — no separate fee is added to the order total.</small></span></div><div><MapPin size={17} /><span><b>Estimated delivery</b><small>Address and delivery timing confirmed during checkout.</small></span></div></div>
        <div className="pdp-actions"><button className="button button-dark" onClick={onAdd} disabled={!product.stock}><ShoppingBag size={16} /> {product.stock ? `Add to bag · ${formatPrice(product.price)}` : 'Out of stock'}</button><button className={isLoved ? 'modal-heart loved' : 'modal-heart'} aria-label={isLoved ? 'Remove from wishlist' : 'Add to wishlist'} onClick={onLove}><Heart size={18} fill={isLoved ? 'currentColor' : 'none'} /></button></div>
        <div className="pdp-assurances"><span><ShieldCheck size={15} /> 7-day easy returns</span><span><BadgeCheck size={15} /> Secure checkout</span></div>
      </div>
    </div>
    <div className="pdp-content-grid">
      <section className="pdp-spec-card"><div className="pdp-section-heading"><div><span>PRODUCT DETAILS</span><h2>Specifications</h2></div></div>
        {specifications.length ? <dl className="pdp-spec-list">{specifications.map(([key, value]) => <div key={key}><dt>{categorySchema?.fields.find((field) => field.key === key)?.label || key.replace(/[_-]/g, ' ')}</dt><dd>{String(value)}</dd></div>)}</dl> : <p className="pdp-empty-specs">{schemaError ? 'Specifications are temporarily unavailable.' : 'Detailed specifications have not been added for this product yet.'}</p>}
      </section>
      <section className="pdp-review-card" id="pdp-reviews">
        <div className="pdp-section-heading"><div><span>REAL EXPERIENCES</span><h2>Customer reviews <small>({reviewSummary.count || 0})</small></h2></div><button className="button button-outline" onClick={() => setReviewOpen((open) => !open)}>{reviewOpen ? 'Close form' : 'Write a review'}</button></div>
        {reviewsLoading && <div className="data-state" role="status"><span className="loading-spinner" /> Loading reviews…</div>}
        {reviewsError && !reviewsLoading && <div className="data-state data-state-error" role="alert"><span>Reviews couldn’t be loaded.</span><button className="button button-outline" type="button" onClick={() => setReviewsRetry((count) => count + 1)}>Try again</button></div>}
        {reviewSent && <div className="review-confirm"><Check size={13} /> Thanks for sharing. Your review is awaiting moderation.</div>}
        {reviewOpen && <form className="review-form pdp-review-form" onSubmit={submitReview}>
          <label>Your rating <span>{[1,2,3,4,5].map((score) => <button type="button" key={score} aria-label={`${score} stars`} onClick={() => setRating(score)}><Star size={17} fill={score <= rating ? 'currentColor' : 'none'} /></button>)}</span></label>
          <textarea value={review} onChange={(event) => setReview(event.target.value)} placeholder="What did you think?" required maxLength={1000} />
          <label className="pdp-photo-upload"><ImagePlus size={16} /> Add photos (up to 4)<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={selectReviewPhotos} /></label>
          {reviewFiles.length > 0 && <div className="pdp-review-photos">{reviewFiles.map((file, index) => <button type="button" key={file.preview} onClick={() => { URL.revokeObjectURL(file.preview); reviewPreviewUrls.current.delete(file.preview); setReviewFiles((current) => current.filter((_, fileIndex) => fileIndex !== index)); }} aria-label="Remove review photo"><img src={file.preview} alt="Review upload preview" /><X size={13} /></button>)}</div>}
          <button className="button button-dark" type="submit" disabled={reviewSubmitting}>{reviewSubmitting ? 'Sharing…' : 'Share your review'}</button>
        </form>}
        {reviews.map((entry) => <article className="pdp-review-item" key={entry._id}><div className="pdp-review-user"><span className="review-avatar">{entry.user?.name?.[0] || 'K'}</span><span><b>{entry.user?.name || 'Customer'}</b><small>{entry.verifiedPurchase ? 'Verified purchase' : 'Customer review'}</small></span><span className="pdp-review-stars">{'★'.repeat(entry.rating)}{'☆'.repeat(5 - entry.rating)}</span></div><p>{entry.comment}</p>{entry.photos?.length > 0 && <div className="pdp-review-photos">{entry.photos.map((photo) => <a key={photo} href={photo} target="_blank" rel="noreferrer"><img src={photo} alt="Customer review" loading="lazy" /></a>)}</div>}</article>)}
        {!reviewsLoading && !reviewsError && reviews.length === 0 && !reviewOpen && <p className="pdp-empty-specs">No reviews yet. Be the first to share your experience.</p>}
      </section>
    </div>
    {recommendations.length > 0 && <section className="pdp-recommendations"><div className="pdp-section-heading"><div><span>MORE TO LOVE</span><h2>More from {product.category}</h2></div></div><div className="pdp-recommendation-grid">{recommendations.map((item) => <button className="pdp-recommendation" key={item.id} onClick={() => { onOpen(item); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><img src={item.image} alt={item.name} loading="lazy" /><span><b>{item.name}</b><small>{formatPrice(item.price)}</small></span></button>)}</div></section>}
  </section>;
}

function AccountDashboard({ token, user, wishlistCount, onUserUpdated, onSignIn, onSignOut, onNotify }) {
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [contactType, setContactType] = useState('email');
  const [contactValue, setContactValue] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [pendingContact, setPendingContact] = useState(null);
  const [resetCode, setResetCode] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setName(user?.name || '');
    setUsername(user?.username || '');
  }, [user?.name, user?.username]);

  const updateProfile = async (event) => {
    event.preventDefault();
    setBusy('profile');
    setError('');
    try {
      const { user: updatedUser } = await apiRequest('/auth/me', {
        method: 'PATCH', token, body: JSON.stringify({ name, username }),
      });
      onUserUpdated(updatedUser);
      onNotify('Your profile details have been saved.');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  };
  const uploadAvatar = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setBusy('avatar');
    setError('');
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const { user: updatedUser } = await apiRequest('/auth/me/avatar', { method: 'POST', token, body: formData });
      onUserUpdated(updatedUser);
      onNotify('Your profile photo has been updated.');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); input.value = ''; }
  };
  const requestContactCode = async (event) => {
    event.preventDefault();
    setBusy('contact');
    setError('');
    try {
      const result = await apiRequest('/auth/me/contacts/request', {
        method: 'POST', token, body: JSON.stringify({ type: contactType, value: contactValue }),
      });
      setPendingContact(contactType);
      setVerificationCode('');
      onNotify(result.message);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  };
  const verifyContact = async (event) => {
    event.preventDefault();
    setBusy('verify');
    setError('');
    try {
      const { user: updatedUser, message } = await apiRequest('/auth/me/contacts/verify', {
        method: 'POST', token, body: JSON.stringify({ type: pendingContact, code: verificationCode }),
      });
      onUserUpdated(updatedUser);
      setPendingContact(null);
      setContactValue('');
      setVerificationCode('');
      onNotify(message);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  };
  const requestPasswordReset = async (event) => {
    event.preventDefault();
    setBusy('reset-request');
    setError('');
    try {
      const result = await apiRequest('/auth/password-reset/request', {
        method: 'POST', body: JSON.stringify({ email: user.email }),
      });
      setResetRequested(true);
      onNotify(result.message);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  };
  const completePasswordReset = async (event) => {
    event.preventDefault();
    setBusy('reset-complete');
    setError('');
    try {
      const result = await apiRequest('/auth/password-reset/complete', {
        method: 'POST', body: JSON.stringify({ email: user.email, code: resetCode, password: newPassword }),
      });
      setResetRequested(false);
      setResetCode('');
      setNewPassword('');
      onNotify(result.message);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  };

  if (!token || !user) return <section className="account-dashboard portal-page">
    <div className="eyebrow"><span /> YOUR BAZARMAX ACCOUNT</div><h1>Your profile.</h1>
    <div className="account-signin-prompt"><p>Sign in to manage your profile, contact details, and security settings.</p><button className="button button-dark" onClick={onSignIn}>Sign in to your account <ArrowRight size={15} /></button></div>
  </section>;

  return <section className="account-dashboard portal-page">
    <div className="account-dashboard-heading"><div><div className="eyebrow"><span /> ACCOUNT SETTINGS</div><h1>Your <em>profile.</em></h1><p className="portal-lead">Manage the details and security for your BazarMax account.</p></div><button className="button button-outline" onClick={onSignOut}>Sign out</button></div>
    {error && <div className="form-error account-error" role="alert">{error}</div>}
    <div className="account-dashboard-grid">
      <section className="account-settings-card account-profile-card">
        <div className="account-card-heading"><span className="account-avatar-large">{user.avatarUrl ? <img src={user.avatarUrl} alt={`${user.name}'s profile`} /> : user.name?.[0]?.toUpperCase() || 'B'}</span><div><h2>Profile information</h2><p>Your photo and account details.</p></div></div>
        <label className="avatar-upload-label"><Camera size={16} /> {busy === 'avatar' ? 'Uploading photo…' : 'Change profile photo'}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={Boolean(busy)} onChange={uploadAvatar} /></label>
        <form className="account-settings-form" onSubmit={updateProfile}>
          <label>Full name<input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required maxLength={100} /></label>
          <label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required minLength={3} maxLength={30} /></label>
          <div className="account-contact-readonly"><span><Mail size={16} /> Email address</span><b>{user.email}</b><small>{user.emailVerified ? <><CircleCheck size={14} /> Verified</> : 'Not verified'}</small></div>
          <div className="account-contact-readonly"><span><Phone size={16} /> Mobile number</span><b>{user.phone || 'Add a Bangladesh mobile number'}</b><small>{user.phoneVerified ? <><CircleCheck size={14} /> Verified</> : 'Not verified'}</small></div>
          <button className="button button-dark" type="submit" disabled={Boolean(busy)}>{busy === 'profile' ? 'Saving profile…' : 'Save profile'}</button>
        </form>
      </section>
      <section className="account-settings-card">
        <div className="account-card-heading"><span className="account-security-icon"><ShieldCheck size={20} /></span><div><h2>Verified contact details</h2><p>A one-time code is sent before contact details are updated.</p></div></div>
        {pendingContact ? <form className="account-settings-form" onSubmit={verifyContact}>
          <p className="verification-instructions">Enter the 6-digit code sent to the contact you provided.</p>
          <label>Verification code<input value={verificationCode} onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" minLength={6} required /></label>
          <div className="account-form-actions"><button className="button button-dark" disabled={Boolean(busy)}>{busy === 'verify' ? 'Verifying…' : 'Verify and update'}</button><button type="button" className="text-link" onClick={() => setPendingContact(null)}>Cancel</button></div>
        </form> : <form className="account-settings-form" onSubmit={requestContactCode}>
          <label>Contact type<select value={contactType} onChange={(event) => setContactType(event.target.value)}><option value="email">Email address</option><option value="phone">Bangladesh mobile number</option></select></label>
          <label>{contactType === 'email' ? 'New email address' : 'New mobile number'}<input type={contactType === 'email' ? 'email' : 'tel'} value={contactValue} onChange={(event) => setContactValue(event.target.value)} autoComplete={contactType === 'email' ? 'email' : 'tel'} placeholder={contactType === 'email' ? 'you@example.com' : '01XXXXXXXXX'} required /></label>
          <button className="button button-dark" disabled={Boolean(busy)}>{busy === 'contact' ? 'Sending code…' : 'Send verification code'}</button>
        </form>}
        <div className="account-security-divider" />
        <div className="account-card-heading"><span className="account-security-icon"><LockKeyhole size={19} /></span><div><h2>Password security</h2><p>Verify access to your account email before setting a new password.</p></div></div>
        {!resetRequested ? <form onSubmit={requestPasswordReset}><button className="button button-outline" disabled={Boolean(busy)}>{busy === 'reset-request' ? 'Sending reset code…' : 'Send password reset code'}</button></form>
          : <form className="account-settings-form" onSubmit={completePasswordReset}>
            <label>Email verification code<input value={resetCode} onChange={(event) => setResetCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" minLength={6} required /></label>
            <label>New password<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" minLength={10} maxLength={128} required /></label>
            <button className="button button-dark" disabled={Boolean(busy)}>{busy === 'reset-complete' ? 'Updating password…' : 'Set new password'}</button>
          </form>}
      </section>
    </div>
    <div className="account-dashboard-foot"><span><Heart size={16} /> {wishlistCount} saved products</span><span><KeyRound size={16} /> Verification codes expire after 10 minutes.</span></div>
  </section>;
}

const policyContent = {
  shipping: { title: 'Delivery information', intro: 'We deliver orders across Bangladesh. Delivery charges and the estimated delivery window are shown during checkout before you place an order.', points: ['Your order confirmation includes the items and total submitted.', 'Cash on delivery is available where shown at checkout.', 'A one-time code is used to confirm delivery.'] },
  returns: { title: 'Returns and support', intro: 'If an item arrives damaged or does not match your order, contact our support team promptly with your order details.', points: ['Return requests should be submitted within seven days of delivery.', 'Keep the item and its packaging until your request is reviewed.', 'Approved refunds are handled through the original order support process.'] },
  privacy: { title: 'Privacy policy', intro: 'BazarMax uses account and order details to operate the storefront, fulfil orders, and protect account access.', points: ['Contact details are used for account verification and order communication.', 'Verification codes are time-limited and are not displayed in your account.', 'You can update profile information from Account settings.'] },
  terms: { title: 'Terms of service', intro: 'By placing an order, you confirm that the order and delivery details are accurate and that you are authorized to use the account.', points: ['Product availability and prices are confirmed when an order is submitted.', 'Please provide a reachable phone number and complete delivery address.', 'Account access and verification codes should be kept private.'] },
};

function PolicyPage({ page, onBack, onNavigatePolicy }) {
  const content = policyContent[page] || { title: 'Customer service', intro: 'For help with an order or your account, visit My orders or Account settings.', points: ['Keep your order code available when asking about a delivery.', 'Never share a verification code with anyone.'] };
  return <section className="policy-page portal-page">
    <button className="text-link" onClick={onBack}><ArrowRight className="back-arrow" size={14} /> Back to shopping</button>
    <div className="eyebrow"><span /> BAZARMAX · CUSTOMER CARE</div><h1>{content.title}.</h1><p className="policy-intro">{content.intro}</p>
    <ul>{content.points.map((point) => <li key={point}><BadgeCheck size={17} />{point}</li>)}</ul>
    <div className="policy-links"><span>More information</span>{Object.entries(policyContent).filter(([key]) => key !== page).map(([key, item]) => <button key={key} onClick={() => onNavigatePolicy(key)}>{item.title}<ArrowRight size={14} /></button>)}</div>
  </section>;
}

function StoreFooter({ onSelectNav, onNavigatePolicy }) {
  return <footer className="store-footer">
    <div className="store-footer-main">
      <div className="store-footer-brand"><button className="brand" onClick={() => onSelectNav('shop')}><span className="brand-mark"><Leaf size={17} /></span><span>BazarMax<small>THOUGHTFUL FINDS, MADE CLOSE</small></span></button><p>Everyday essentials and thoughtful finds, delivered across Bangladesh.</p><div className="footer-trust-badges"><span><ShieldCheck size={15} /> Secure account</span><span><Truck size={15} /> Nationwide delivery</span><span><BadgeCheck size={15} /> Verified delivery</span></div></div>
      <div className="store-footer-column"><h3>Customer service</h3><button onClick={() => onSelectNav('orders')}>Track an order</button><button onClick={() => onSelectNav('account')}>Account settings</button><button onClick={() => onNavigatePolicy('returns')}>Returns and support</button><button onClick={() => onNavigatePolicy('customer-service')}>Contact and help</button></div>
      <div className="store-footer-column"><h3>Policies</h3><button onClick={() => onNavigatePolicy('shipping')}>Delivery information</button><button onClick={() => onNavigatePolicy('returns')}>Returns policy</button><button onClick={() => onNavigatePolicy('privacy')}>Privacy policy</button><button onClick={() => onNavigatePolicy('terms')}>Terms of service</button></div>
    </div>
    <div className="store-footer-bottom"><span>© {new Date().getFullYear()} BazarMax</span><span>Clear pricing · Cash on delivery · Support for every order</span></div>
  </footer>;
}

function CompareModal({ items, onClose, onRemove }) {
  return <motion.div className="overlay modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}><motion.div className="compare-modal" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}><div className="compare-heading"><div><div className="eyebrow"><span /> A CLOSER LOOK</div><h2>Find the one that <em>feels right.</em></h2></div><button className="icon-button" onClick={onClose} aria-label="Close comparison"><X size={19} /></button></div>{items.length ? <div className="compare-table"><div className="compare-attribute">The good stuff</div>{items.map((product) => <div className="compare-product" key={product.id}><button className="compare-remove" onClick={() => onRemove(product.id)} aria-label={`Remove ${product.name}`}><X size={13} /></button><img src={product.image} alt={product.name} /><b>{product.name}</b></div>)}<div className="compare-attribute">Price</div>{items.map((product) => <strong key={product.id}>{formatPrice(product.price)}</strong>)}<div className="compare-attribute">Category</div>{items.map((product) => <span key={product.id}>{product.category}</span>)}<div className="compare-attribute">Customer rating</div>{items.map((product) => <span className="compare-rating" key={product.id}><Star size={12} fill="currentColor" /> {product.rating} ({product.reviews})</span>)}<div className="compare-attribute">Availability</div>{items.map((product) => <span key={product.id}>{product.stock < 15 ? `Only ${product.stock} left` : 'In stock'}</span>)}</div> : <p className="compare-empty">Add at least one product to compare.</p>}</motion.div></motion.div>;
}

function AccountModal({ user, onClose, onAuth, onSignOut, wishlistCount }) {
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetRequested, setResetRequested] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (mode === 'reset') {
        if (!resetRequested) {
          await apiRequest('/auth/password-reset/request', { method: 'POST', body: JSON.stringify({ email: form.email }) });
          setResetRequested(true);
          return;
        }
        await apiRequest('/auth/password-reset/complete', {
          method: 'POST',
          body: JSON.stringify({ email: form.email, code: form.code, password: form.password }),
        });
        setMode('login');
        setResetRequested(false);
        setError('Password reset. You can now sign in with your new password.');
        return;
      }
      const { token: authToken, user: authUser } = await apiRequest(`/auth/${mode === 'login' ? 'login' : 'register'}`, { method: 'POST', body: JSON.stringify(form) });
      onAuth({ token: authToken, user: authUser });
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  };
  const isReset = mode === 'reset';
  return <motion.div className="overlay modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <motion.div className="account-modal" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}>
      <button className="modal-close icon-button" onClick={onClose} aria-label="Close account"><X size={19} /></button>
      {user ? <>
        <span className="account-avatar">{user.name?.[0] || 'K'}</span>
        <div className="eyebrow"><span /> YOUR LITTLE CORNER</div>
        <h2>Good to see you,<br /><em>{user.name}.</em></h2>
        <p>{user.email}</p>
        <div className="account-links">
          <button onClick={onClose}><Heart size={17} /><span><b>Your wishlist</b><small>{wishlistCount} saved finds</small></span><ChevronRight size={16} /></button>
          <button onClick={onClose}><Package size={17} /><span><b>Your orders</b><small>Track a delivery in My orders</small></span><ChevronRight size={16} /></button>
          <button><Wallet size={17} /><span><b>Wallet balance</b><small>{formatPrice(user.walletBalance || 0)}</small></span><ChevronRight size={16} /></button>
        </div>
        <div className="account-signout"><button onClick={() => { onSignOut(); onClose(); }}>Sign out</button></div>
      </> : <>
        <div className="eyebrow"><span /> YOUR BAZARMAX ACCOUNT</div>
        <h2>{mode === 'login' ? 'Welcome back.' : mode === 'register' ? 'Create your account.' : 'Reset your password.'}</h2>
        <p>{isReset ? 'We’ll email a one-time code to verify your account.' : 'Sign in to save your orders and manage your account.'}</p>
        <form className="account-form" onSubmit={submit}>
          {mode === 'register' && <>
            <label>Full name<input name="name" autoComplete="name" required /></label>
            <label>Username<input name="username" autoComplete="username" minLength="3" required /></label>
            <label>Phone<input name="phone" autoComplete="tel" /></label>
          </>}
          <label>Email<input type="email" name="email" autoComplete="email" required /></label>
          {isReset && resetRequested && <label>Verification code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label>}
          {(!isReset || resetRequested) && <label>{isReset ? 'New password' : 'Password'}
            <input type="password" name="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength="10" maxLength="128" required />
          </label>}
          {error && <p className={error.startsWith('Password reset.') ? 'form-success' : 'form-error'} role="status">{error}</p>}
          <button className="button button-dark" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create account' : resetRequested ? 'Set new password' : 'Send reset code'}
          </button>
        </form>
        <div className="account-signout">
          {mode === 'login' ? <>
            New here? <button onClick={() => { setError(''); setMode('register'); }}>Create account</button>
            <button onClick={() => { setError(''); setMode('reset'); }}>Forgot password?</button>
          </> : <button onClick={() => { setError(''); setResetRequested(false); setMode('login'); }}>Back to sign in</button>}
        </div>
      </>}
    </motion.div>
  </motion.div>;
}

function CheckoutModal({ cart, subtotal, token, onClose, onSignIn, onComplete, onError }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    if (!token) return onSignIn();
    setBusy(true);
    setError('');
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const { order } = await apiRequest('/orders', {
        method: 'POST',
        token,
        body: JSON.stringify({
          items: cart.map((item) => ({ productId: item.id, quantity: item.quantity })),
          paymentMethod: 'cod',
          shippingAddress: fields,
        }),
      });
      onComplete(order);
    } catch (requestError) {
      setError(requestError.message);
      onError(requestError.message);
    } finally { setBusy(false); }
  };
  return <motion.div className="overlay modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}><motion.div className="checkout-modal" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12}}><button className="modal-close icon-button" onClick={onClose} aria-label="Close checkout"><X size={19} /></button><div className="eyebrow"><span /> CASH ON DELIVERY</div><h2>Send your good things.</h2><p>Your order total is <b>{formatPrice(subtotal)}</b>. Delivery is free across Bangladesh; cash on delivery is the only available payment method.</p>{token ? <form className="account-form" onSubmit={submit}><label>Recipient name<input name="recipient" autoComplete="name" required /></label><label>Phone number<input name="phone" type="tel" autoComplete="tel" required /></label><label>Street address<input name="address" autoComplete="street-address" required /></label><label>District<input name="district" required /></label>{error && <p className="form-error">{error}</p>}<button className="button button-dark" disabled={busy}>{busy ? 'Placing order…' : <>Place COD order · {formatPrice(subtotal)}</>}</button></form> : <><p>Sign in or create an account to place your order.</p><button className="button button-dark" onClick={onSignIn}>Sign in to continue</button></>}</motion.div></motion.div>;
}

export default App;
