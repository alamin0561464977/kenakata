import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck,
  ChevronUp, CalendarDays, CircleHelp, Clock3, Eye, Heart, ImagePlus, KeyRound, LayoutDashboard, LockKeyhole, Mail, MapPin, Menu, Minus, Moon, Package, Pencil, Phone, Plus, Search,
  ShieldCheck, ShoppingBag, ShoppingCart, SlidersHorizontal, Sparkles, Star, Sun, Truck, UserRound,
  Upload, Video, Wallet, X, Zap, ZoomIn, ZoomOut,
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import BrandLogo from './components/BrandLogo';
import { CheckoutFlow, OrderSuccessPage } from './components/CheckoutFlow';
import SpecialForYouCarousel from './components/SpecialForYouCarousel';
import SpecialCarouselManager from './components/SpecialCarouselManager';
import { formatPrice, salesData } from './data';
import {
  addToCart as addToCartAction,
  changeQuantity as changeQuantityAction,
  clearCart as clearCartAction,
  clearSession as clearSessionAction,
  setWishlist as setWishlistAction,
  setSession as setSessionAction,
  toggleCompare as toggleCompareAction,
  toggleTheme as toggleThemeAction,
  toggleWishlist as toggleWishlistAction,
} from './store';
import {
  apiRequest,
  apiRequestWithRetry,
  carouselSlidesFromApi,
  DEFAULT_CAROUSEL_SLIDES,
  productDiscountPercent,
  productFromApi,
  productMediaFrom,
  productPageFromApi,
  PRODUCT_BATCH_SIZE,
} from './api';
import { authErrorMessage } from './auth/useAuthError';
import { rankFeaturedProducts } from './recommendations';
import { useAuth } from './auth/AuthContext';
import {
  exchangeFirebaseSession,
  getFirebaseAuth,
  isFirebaseConfigured,
  signOutFirebase,
} from './auth/firebase';

const BATCH_SIZE = PRODUCT_BATCH_SIZE;
const MAX_PROMO_SLIDES = 3;
const ADMIN_SECTIONS = ['Overview', 'Users', 'Orders', 'Products', 'Carousel Manager', 'Special Carousel', 'Categories', 'Checkout Settings'];
const ADMIN_SECTION_PATHS = {
  Overview: '',
  Users: 'users',
  Orders: 'orders',
  Products: 'products',
  'Carousel Manager': 'carousel',
  'Special Carousel': 'special-carousel',
  Categories: 'categories',
  'Checkout Settings': 'checkout',
};
const CORE_CATEGORIES = ['Electronics', 'Cosmetics', 'Beauty', 'Toys'];
const CORE_CATEGORY_IMAGES = {
  Electronics: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=480&q=80',
  Cosmetics: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=480&q=80',
  Beauty: 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?auto=format&fit=crop&w=480&q=80',
  Toys: 'https://images.unsplash.com/photo-1599623560574-39d485900c95?auto=format&fit=crop&w=480&q=80',
};
const navItems = [
  { id: 'shop', label: 'Shop', icon: ShoppingBag },
  { id: 'orders', label: 'My orders', icon: Package },
  { id: 'wallet', label: 'My wallet', icon: Wallet },
  { id: 'account', label: 'My account', icon: UserRound },
  { id: 'admin', label: 'Admin dashboard', icon: LayoutDashboard },
];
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

async function uploadAdminImage(file, token) {
  if (!file) throw new Error('Choose an image to upload.');
  if (!token) throw new Error('Sign in with the administrator account to upload banner images.');
  const formData = new FormData();
  formData.append('image', file);
  return apiRequest('/admin/media', { method: 'POST', token, body: formData });
}

function App() {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { loading: authLoading } = useAuth();
  const { theme, cart, wishlist, comparison, token, user } = useSelector((state) => state.commerce);
  const cartProductIds = useMemo(() => [...new Set(cart.map((item) => String(item.id)))].sort().join(','), [cart]);
  const cartProductsQuery = useQuery({
    queryKey: ['cart-products', cartProductIds],
    queryFn: async () => {
      const { items } = await apiRequest(`/products?ids=${encodeURIComponent(cartProductIds)}`);
      return items.map(productFromApi);
    },
    enabled: Boolean(cartProductIds) && !authLoading,
    refetchInterval: cartProductIds ? 30000 : false,
  });
  const freshCartProducts = useMemo(() => new Map(
    (cartProductsQuery.data || []).map((product) => [String(product.id), product]),
  ), [cartProductsQuery.data]);
  const activeCart = authLoading ? [] : cart.map((item) => {
    const currentProduct = freshCartProducts.get(String(item.id));
    return currentProduct ? { ...item, ...currentProduct, quantity: item.quantity } : item;
  });
  const isAdmin = user?.role === 'admin';
  const backendTokenRef = useRef(token);
  backendTokenRef.current = token;
  const setSession = useCallback((nextToken, nextUser) => dispatch(setSessionAction({ token: nextToken, user: nextUser })), [dispatch]);
  const clearSession = useCallback(() => dispatch(clearSessionAction()), [dispatch]);
  const clearCart = useCallback(() => dispatch(clearCartAction()), [dispatch]);
  const toggleTheme = useCallback(() => dispatch(toggleThemeAction()), [dispatch]);
  const addToCart = useCallback((product) => dispatch(addToCartAction(product)), [dispatch]);
  const changeQuantity = useCallback((id, delta) => dispatch(changeQuantityAction({ id, delta })), [dispatch]);
  const wishlistSync = useRef(Promise.resolve());
  const toggleCompare = useCallback((id) => dispatch(toggleCompareAction(id)), [dispatch]);
  const cartCount = () => activeCart.reduce((sum, item) => sum + item.quantity, 0);
  const [liveProducts, setLiveProducts] = useState(null);
  const [searchError, setSearchError] = useState('');
  const [catalogPageInfo, setCatalogPageInfo] = useState({ page: 1, pages: 1, total: 0 });
  const [serverCategories, setServerCategories] = useState([]);
  const [serverSearchProducts, setServerSearchProducts] = useState(null);
  const [searchPageInfo, setSearchPageInfo] = useState({ page: 1, pages: 1, total: 0 });
  const [searchLoading, setSearchLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');
  const [carouselLoading, setCarouselLoading] = useState(true);
  const [carouselError, setCarouselError] = useState('');
  const [homeCategories, setHomeCategories] = useState([]);
  const [homeCategoriesLoading, setHomeCategoriesLoading] = useState(true);
  const [homeCategoriesError, setHomeCategoriesError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [activeNav, setActiveNav] = useState('shop');
  const [adminSection, setAdminSection] = useState('Overview');
  const [adminDetailId, setAdminDetailId] = useState('');
  const [productBehavior, setProductBehavior] = useState({ viewedIds: [], searchTerms: [] });
  const [productBehaviorOwner, setProductBehaviorOwner] = useState('');
  const [orderedProductIds, setOrderedProductIds] = useState([]);
  const behaviorOwnerKey = user?._id || user?.userId || 'guest';
  const [carouselSlides, setCarouselSlides] = useState(DEFAULT_CAROUSEL_SLIDES);
  const [category, setCategory] = useState('All Products');
  const [sortBy, setSortBy] = useState('featured');
  const [dealsOnly, setDealsOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [searchSubmitCount, setSearchSubmitCount] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [orderCount, setOrderCount] = useState(0);
  const [cartOpen, setCartOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productRouteLoading, setProductRouteLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [tracking, setTracking] = useState('');
  const [orderSuccessPreview, setOrderSuccessPreview] = useState(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [policyPage, setPolicyPage] = useState('');
  const activeCatalogQuery = useRef('');
  const handledSearchSubmit = useRef(0);

  const catalogQuery = useQuery({
    queryKey: ['products', 'catalog', BATCH_SIZE],
    queryFn: async ({ signal }) => productPageFromApi(await apiRequest(
      `/products?page=1&limit=${BATCH_SIZE}`,
      { signal },
    ), 1),
    retry: (failureCount, error) => {
      const status = error.response?.status;
      return failureCount < 2 && (!status || status === 429 || status >= 500);
    },
    refetchInterval: 30000,
  });
  const checkoutSettingsQuery = useQuery({
    queryKey: ['checkout-settings'],
    queryFn: async () => (await apiRequest('/storefront/checkout-settings')).settings,
    retry: 2,
  });
  const checkoutSettings = checkoutSettingsQuery.data;
  const specialCarouselQuery = useQuery({
    queryKey: ['special-carousel'],
    queryFn: async () => apiRequest('/storefront/special-carousel'),
    retry: 2,
  });
  const specialCarouselSettings = specialCarouselQuery.data?.settings || {
    enabled: true,
    title: 'Special for You',
    itemCount: 10,
    slideDelay: 2000,
    animationSpeed: 450,
  };
  const specialCarouselItems = useMemo(() => (specialCarouselQuery.data?.items || []).map((item) => {
    const product = productFromApi(item.product);
    return { ...product, image: item.image || product.image };
  }), [specialCarouselQuery.data]);
  const catalogLoading = catalogQuery.isLoading;
  const catalogError = catalogQuery.error?.message || '';

  const catalog = liveProducts ?? [];
  const availableCategories = useMemo(() => {
    const allCategories = [...new Set([...serverCategories, ...catalog.map((product) => product.category).filter(Boolean)]
      .map(displayCategoryName).filter(Boolean))];
    const preferred = CORE_CATEGORIES;
    const preferredNames = new Set(preferred.map((item) => item.toLowerCase()));
    const categoryVisibility = new Map(homeCategories.map((item) => [displayCategoryName(item.category).toLowerCase(), item.visible]));
    return ['All Products', ...preferred.filter((item) => categoryVisibility.get(item.toLowerCase()) !== false), ...allCategories
      .filter((item) => categoryVisibility.get(item.toLowerCase()) !== false)
      .filter((item) => !preferredNames.has(item.toLowerCase()))
      .sort((left, right) => left.localeCompare(right))];
  }, [catalog, homeCategories, serverCategories]);
  activeCatalogQuery.current = `${search.trim()}\u0000${category === 'All Products' ? '' : category}`;

  useEffect(() => {
    setProductBehaviorOwner(behaviorOwnerKey);
    try {
      const saved = JSON.parse(localStorage.getItem(`bazarmax:behavior:${behaviorOwnerKey}`) || '{}');
      setProductBehavior({
        viewedIds: Array.isArray(saved.viewedIds) ? saved.viewedIds.filter((id) => typeof id === 'string').slice(0, 30) : [],
        searchTerms: Array.isArray(saved.searchTerms) ? saved.searchTerms.filter((term) => typeof term === 'string').slice(0, 12) : [],
      });
    } catch (error) {
      console.warn('Could not restore product recommendation history:', error);
      setProductBehavior({ viewedIds: [], searchTerms: [] });
    }
  }, [behaviorOwnerKey]);

  useEffect(() => {
    if (catalogQuery.data) {
      setLiveProducts(catalogQuery.data.items.map(productFromApi));
      setCatalogPageInfo(catalogQuery.data);
    }
    if (catalogQuery.error) notify(catalogQuery.error.message);
  }, [catalogQuery.data, catalogQuery.error]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    apiRequestWithRetry('/products/categories', { signal: controller.signal })
      .then(({ categories: result }) => {
        if (active) {
          setServerCategories(result);
          setCategoryError('');
        }
      })
      .catch((error) => {
        if (active) setCategoryError(error.message);
      });
    return () => { active = false; controller.abort(); };
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setCarouselLoading(true);
    setCarouselError('');
    apiRequestWithRetry('/storefront/carousel', { signal: controller.signal })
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
    return () => { active = false; controller.abort(); };
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setHomeCategoriesLoading(true);
    setHomeCategoriesError('');
    apiRequestWithRetry('/storefront/home-categories', { signal: controller.signal })
      .then(({ categories: result }) => {
        if (active) setHomeCategories(result);
      })
      .catch((error) => {
        if (active) setHomeCategoriesError(error.message);
      })
      .finally(() => { if (active) setHomeCategoriesLoading(false); });
    return () => { active = false; controller.abort(); };
  }, []);

  useEffect(() => {
    const query = search.trim();
    const selectedCategory = category === 'All Products' ? '' : category;
    const submitted = searchSubmitCount !== handledSearchSubmit.current;
    if (submitted) handledSearchSubmit.current = searchSubmitCount;
    if (!query && !selectedCategory) {
      setServerSearchProducts(null);
      setSearchPageInfo({ page: 1, pages: 1, total: 0 });
      setSearchLoading(false);
      setSearchError('');
      return undefined;
    }
    let active = true;
    const controller = new AbortController();
    setSearchPageInfo({ page: 1, pages: 1, total: 0 });
    setSearchLoading(true);
    setSearchError('');
    setLoadMoreError('');
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ page: '1', limit: String(BATCH_SIZE) });
      if (query) params.set('q', query);
      if (selectedCategory) params.set('category', selectedCategory);
      apiRequestWithRetry(`/products?${params.toString()}`, { signal: controller.signal })
        .then((result) => {
          if (!active) return;
          const page = productPageFromApi(result, 1);
          setServerSearchProducts(page.items.map(productFromApi));
          setSearchPageInfo(page);
          setSearchError('');
        })
        .catch((error) => {
          if (active) {
            setSearchError(error.message);
            notify(error.message);
          }
        })
        .finally(() => { if (active) setSearchLoading(false); });
    }, submitted ? 0 : 250);
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [search, category, searchSubmitCount]);

  useEffect(() => {
    if (!token) {
      setOrderCount(0);
      setOrderedProductIds([]);
      return undefined;
    }
    let active = true;
    apiRequest('/orders/mine', { token })
      .then(({ orders: result }) => {
        if (!active) return;
        setOrderCount(result.length);
        setOrderedProductIds([...new Set(result.flatMap((order) => order.items
          .map((item) => typeof item.product === 'string' ? item.product : item.product?._id)
          .filter(Boolean)))]);
      })
      .catch((error) => { if (active) notify(error.message); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    apiRequest('/auth/me', { token })
      .then(({ user: currentUser }) => { if (active) setSession(token, currentUser); })
      .catch(async (error) => {
        if (!active) return;
        if (error.response?.status === 401 && isFirebaseConfigured()) {
          let firebaseUser = null;
          try {
            firebaseUser = getFirebaseAuth().currentUser;
          } catch (refreshError) {
            if (active) notify(authErrorMessage(refreshError));
          }
          if (firebaseUser) {
            try {
              const session = await exchangeFirebaseSession(firebaseUser, true);
              if (active) {
                setSession(session.token, session.user);
                return;
              }
            } catch (refreshError) {
              if (active) notify(authErrorMessage(refreshError));
            }
          }
        }
        if (active) {
          clearSession();
          if (error.response?.status !== 401) notify(error.message);
        }
      });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const productCategory = selectedProduct ? displayCategoryName(selectedProduct.category) : '';
    const searchTerm = search.trim();
    const title = selectedProduct
      ? `${selectedProduct.name} | BazarMax Bangladesh`
      : activeNav === 'admin' ? `${adminDetailId ? `${adminSection === 'Users' ? 'Customer' : 'Order'} details` : adminSection} | BazarMax`
        : activeNav === 'policy' ? `${policyContent[policyPage]?.title || 'Customer service'} | BazarMax`
          : activeNav === 'shop' && searchTerm ? `${searchTerm} online in Bangladesh | BazarMax`
            : activeNav === 'shop' && category !== 'All Products' ? `${category} online shopping in Bangladesh | BazarMax`
              : activeNav === 'shop' ? 'Online Shopping in Bangladesh | BazarMax' : `${navItems.find((item) => item.id === activeNav)?.label || 'BazarMax'} | BazarMax`;
    document.title = title;
    const descriptionContent = selectedProduct
      ? `${selectedProduct.name}${productCategory ? ` (${productCategory})` : ''} available online at BazarMax. Check the latest price in Bangladesh and order with reliable delivery.`
      : activeNav === 'shop' && searchTerm
        ? `Shop ${searchTerm} online in Bangladesh at BazarMax. Browse available products, compare prices and get reliable delivery across the country.`
        : activeNav === 'shop' && category !== 'All Products'
          ? `Shop ${category.toLowerCase()} online in Bangladesh at BazarMax. Browse the latest products, compare prices and get reliable delivery across the country.`
      : activeNav === 'shop'
        ? 'Shop fashion, home and living, beauty and electronics online in Bangladesh at BazarMax, with great prices and reliable nationwide delivery.'
        : 'Explore Bazar Max online shopping in Bangladesh, with secure checkout and reliable delivery.';
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = descriptionContent;
    const keywords = selectedProduct
      ? [selectedProduct.name, `${selectedProduct.name} price in Bangladesh`, `${selectedProduct.name} online Bangladesh`, productCategory, 'online shopping Bangladesh', 'BazarMax', 'বাংলাদেশে অনলাইন কেনাকাটা']
      : searchTerm && activeNav === 'shop'
        ? [searchTerm, `${searchTerm} online Bangladesh`, `${searchTerm} price in Bangladesh`, 'online shopping Bangladesh', 'BazarMax']
        : category !== 'All Products' && activeNav === 'shop'
          ? [`${category} Bangladesh`, `${category} online shopping Bangladesh`, `buy ${category} online`, `বাংলাদেশে ${category.toLowerCase()} কেনাকাটা`, 'BazarMax']
          : ['online shopping Bangladesh', 'online shopping in Bangladesh', 'BazarMax', 'buy online Bangladesh', 'online shopping Dhaka', 'fashion Bangladesh', 'home and living Bangladesh', 'beauty products Bangladesh', 'electronics Bangladesh', 'বাংলাদেশে অনলাইন কেনাকাটা'];
    const keywordsMeta = document.querySelector('meta[name="keywords"]');
    if (keywordsMeta) keywordsMeta.content = [...new Set(keywords.filter(Boolean))].join(', ');
    const openGraphTitle = document.querySelector('meta[property="og:title"]');
    if (openGraphTitle) openGraphTitle.content = title;
    const openGraphDescription = document.querySelector('meta[property="og:description"]');
    if (openGraphDescription) openGraphDescription.content = descriptionContent;
    const twitterTitle = document.querySelector('meta[name="twitter:title"]');
    if (twitterTitle) twitterTitle.content = title;
    const twitterDescription = document.querySelector('meta[name="twitter:description"]');
    if (twitterDescription) twitterDescription.content = descriptionContent;
    const robots = document.querySelector('meta[name="robots"]');
    if (robots) robots.content = activeNav === 'shop' || activeNav === 'policy' ? 'index, follow' : 'noindex, follow';
    const openGraphImage = document.querySelector('meta[property="og:image"]');
    if (openGraphImage) openGraphImage.content = selectedProduct?.image || 'https://www.bazarmex.com/logo.svg';
    const twitterImage = document.querySelector('meta[name="twitter:image"]');
    if (twitterImage) twitterImage.content = openGraphImage?.content || 'https://www.bazarmex.com/logo.svg';
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = `${window.location.origin}${selectedProduct
      ? `/products/${selectedProduct.slug}`
      : activeNav === 'admin' ? location.pathname
          : activeNav === 'account' ? '/account'
            : activeNav === 'policy' ? policyPage === 'privacy' ? '/privacy-policy' : `/policies/${policyPage}` : '/'}`;
    const openGraphUrl = document.querySelector('meta[property="og:url"]');
    if (openGraphUrl) openGraphUrl.content = canonical.href;
  }, [selectedProduct, activeNav, adminDetailId, adminSection, location.pathname, policyPage, category, search]);

  useEffect(() => {
    let active = true;
    const syncProductRoute = async () => {
      const pathname = location.pathname.replace(/\/+$/, '') || '/';
      if (pathname.startsWith('/admin')) {
        if (authLoading) {
          setProductRouteLoading(false);
          return;
        }
        if (!isAdmin) {
          setProductRouteLoading(false);
          setActiveNav('shop');
          navigate('/', { replace: true });
          return;
        }
        const adminRoute = pathname.match(/^\/admin(?:\/(users|orders|products|carousel|special-carousel|categories|checkout)(?:\/([^/]+))?)?$/);
        if (!adminRoute) {
          navigate('/admin', { replace: true });
          return;
        }
        const sectionByPath = {
          users: 'Users',
          orders: 'Orders',
          products: 'Products',
          carousel: 'Carousel Manager',
          'special-carousel': 'Special Carousel',
          categories: 'Categories',
          checkout: 'Checkout Settings',
        };
        const section = sectionByPath[adminRoute[1]] || 'Overview';
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setAdminSection(section);
        setAdminDetailId(adminRoute[2] ? decodeURIComponent(adminRoute[2]) : '');
        setActiveNav('admin');
        return;
      }
      if (pathname === '/order-success') {
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setPolicyPage('');
        setActiveNav('shop');
        return;
      }
      if (pathname === '/account') {
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setPolicyPage('');
        setActiveNav('account');
        return;
      }
      if (pathname === '/privacy-policy') {
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setPolicyPage('privacy');
        setActiveNav('policy');
        return;
      }
      const policyMatch = pathname.match(/^\/policies\/(about|returns|shipping|privacy|terms|customer-service)$/);
      if (policyMatch) {
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setPolicyPage(policyMatch[1]);
        setActiveNav('policy');
        return;
      }
      const slug = pathname.match(/^\/products\/([^/]+)$/)?.[1];
      if (!slug) {
        setProductRouteLoading(false);
        setSelectedProduct(null);
        setPolicyPage('');
        if (['admin', 'account', 'policy'].includes(activeNav)) setActiveNav('shop');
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
    return () => { active = false; };
  }, [activeNav, authLoading, catalog, catalogLoading, isAdmin, location.pathname, navigate, selectedProduct]);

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
  const subtotal = activeCart.reduce((sum, product) => sum + product.price * product.quantity, 0);
  const featuredProducts = useMemo(() => rankFeaturedProducts(catalog, {
    favoriteIds: wishlist,
    viewedIds: productBehaviorOwner === behaviorOwnerKey ? productBehavior.viewedIds : [],
    orderedIds: orderedProductIds,
    searchTerms: productBehaviorOwner === behaviorOwnerKey ? productBehavior.searchTerms : [],
  }), [behaviorOwnerKey, catalog, orderedProductIds, productBehavior, productBehaviorOwner, wishlist]);
  const specialProducts = specialCarouselItems.length
    ? specialCarouselItems
    : featuredProducts.slice(0, specialCarouselSettings.itemCount);

  const notify = (message) => setToast(message);
  const persistProductBehavior = (next) => {
    setProductBehavior(next);
    setProductBehaviorOwner(behaviorOwnerKey);
    try {
      localStorage.setItem(`bazarmax:behavior:${behaviorOwnerKey}`, JSON.stringify(next));
    } catch (error) {
      console.warn('Could not save product recommendation history:', error);
    }
  };
  const recordProductView = (id) => persistProductBehavior({
    ...productBehavior,
    viewedIds: [id, ...productBehavior.viewedIds.filter((entry) => entry !== id)].slice(0, 30),
  });
  const recordSearchTerm = (term) => {
    const value = term.trim();
    if (!value) return;
    persistProductBehavior({
      ...productBehavior,
      searchTerms: [value, ...productBehavior.searchTerms.filter((entry) => entry.toLowerCase() !== value.toLowerCase())].slice(0, 12),
    });
  };
  const toggleWishlist = (id) => {
    const nextWishlist = wishlist.includes(id)
      ? wishlist.filter((productId) => productId !== id)
      : [...wishlist, id];
    dispatch(toggleWishlistAction(id));
    if (!token) return;
    wishlistSync.current = wishlistSync.current
      .catch(() => undefined)
      .then(() => apiRequest('/auth/me/favorites', {
        method: 'PUT',
        token,
        body: JSON.stringify({ favoriteProducts: nextWishlist }),
      }))
      .then(({ user: updatedUser }) => setSession(token, updatedUser))
      .catch((error) => {
        dispatch(setWishlistAction(user?.favoriteProducts || []));
        notify(error.message);
      });
  };
  const navigateToAuth = (page) => {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    navigate(`/${page}?redirect=${encodeURIComponent(returnTo)}`);
  };
  const openProduct = (product) => {
    recordProductView(product.id);
    navigate(`/products/${product.slug}`);
    setSelectedProduct(product);
  };
  const closeProduct = () => {
    navigate('/', { replace: true });
    setSelectedProduct(null);
  };
  const openAccount = () => {
    if (!user) {
      navigateToAuth('login');
      return;
    }
    if (location.pathname !== '/account') navigate('/account');
    setSelectedProduct(null);
    setPolicyPage('');
    setActiveNav('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const navigatePolicy = (page) => {
    const path = page === 'privacy' ? '/privacy-policy' : `/policies/${page}`;
    navigate(path);
    setSelectedProduct(null);
    setPolicyPage(page);
    setActiveNav('policy');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const navigateAdminSection = (section, detailId = '') => {
    const sectionPath = ADMIN_SECTION_PATHS[section];
    if (sectionPath == null) return;
    const path = `/admin${sectionPath ? `/${sectionPath}` : ''}${detailId ? `/${encodeURIComponent(detailId)}` : ''}`;
    if (location.pathname !== path) navigate(path);
    setAdminSection(section);
    setAdminDetailId(detailId);
    setSelectedProduct(null);
    setPolicyPage('');
    setActiveNav('admin');
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const addProduct = (product) => {
    addToCart(product);
    notify(`${product.name} added to your bag`);
  };
  const selectNav = (id) => {
    const pathname = location.pathname.replace(/\/+$/, '') || '/';
    if (id === 'admin') {
      navigateAdminSection('Overview');
      setSearch('');
      setDealsOnly(false);
      return;
    }
    const nextPath = id === 'account' ? '/account' : '/';
    if (id === 'account' || pathname === '/order-success' || pathname.startsWith('/admin') || pathname === '/account' || pathname.startsWith('/products/') || pathname.startsWith('/policies/')) {
      if (pathname !== nextPath) navigate(nextPath);
    }
    if (id !== 'shop' || pathname.startsWith('/products/')) setSelectedProduct(null);
    setPolicyPage('');
    setActiveNav(id);
    setSearch('');
    setDealsOnly(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const openCarouselManager = () => {
    navigateAdminSection('Carousel Manager');
  };
  const openSpecialCarouselManager = () => {
    navigateAdminSection('Special Carousel');
  };
  const leaveAdminRoute = () => {
    const pathname = location.pathname.replace(/\/+$/, '') || '/';
    if (pathname.startsWith('/admin') || pathname === '/account' || pathname === '/privacy-policy' || pathname.startsWith('/policies/') || pathname.startsWith('/products/')) {
      navigate('/');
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
    recordSearchTerm(search);
    leaveAdminRoute();
    setActiveNav('shop');
    setSearchOpen(false);
    setSearchSubmitCount((count) => count + 1);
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
      const result = await apiRequestWithRetry(`/products?${params.toString()}`);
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
    const storefrontProduct = { ...rawProduct };
    delete storefrontProduct.sourcing;
    const savedProduct = productFromApi(storefrontProduct);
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
        policyPage={policyPage}
        dealsOnly={dealsOnly}
        collapsed={sidebarCollapsed}
        open={mobileNavOpen}
        isAdmin={isAdmin}
        theme={theme}
        onToggleCollapsed={() => setSidebarCollapsed((collapsed) => !collapsed)}
        onToggleTheme={toggleTheme}
        onClose={() => setMobileNavOpen(false)}
        onSelectNav={selectNav}
        onSelectDeals={selectDeals}
        onOpenAccount={openAccount}
        onNavigatePolicy={navigatePolicy}
      />
      <div className="workspace">
        <div className="announcement">
          <Sparkles size={13} /> Thoughtful finds, delivered with care <span className="announcement-code">MADE FOR BD</span>
          <span className="announcement-divider">·</span> Shop everyday favourites
          <button aria-label="Dismiss announcement" onClick={(event) => event.currentTarget.parentElement.remove()}><X size={14} /></button>
        </div>
        <Navbar
          activeNav={activeNav}
          mobileNavOpen={mobileNavOpen}
          search={search}
          searchOpen={searchOpen}
          suggestions={suggestions}
          orderCount={orderCount}
          cartCount={cartCount()}
          theme={theme}
          user={user}
          isAdmin={isAdmin}
          onToggleMenu={() => setMobileNavOpen((open) => !open)}
          onSelectNav={selectNav}
          onSubmitSearch={submitSearch}
          onSearchChange={(value) => {
            leaveAdminRoute();
            setServerSearchProducts(null);
            setSearchPageInfo({ page: 1, pages: 1, total: 0 });
            setSearch(value);
            setActiveNav('shop');
          }}
          onSearchFocus={() => setSearchOpen(true)}
          onSearchBlur={() => setTimeout(() => setSearchOpen(false), 150)}
          onClearSearch={() => setSearch('')}
          onSuggestionSelect={(product) => { leaveAdminRoute(); recordSearchTerm(product.name); setSearch(product.name); setActiveNav('shop'); }}
          onToggleTheme={toggleTheme}
          onOpenAccount={openAccount}
          onOpenCart={() => setCartOpen(true)}
        />

        <main>
        {location.pathname === '/order-success' ? <OrderSuccessPage
          token={token}
          code={new URLSearchParams(location.search).get('code') || ''}
          paymentState={new URLSearchParams(location.search).get('payment') || ''}
          initialOrder={orderSuccessPreview}
          onClearCart={clearCart}
          onTrackOrders={() => { navigate('/'); setActiveNav('orders'); }}
          onContinueShopping={() => { navigate('/'); setActiveNav('shop'); }}
          onSignIn={() => navigateToAuth('login')}
        /> : <>
        {productRouteLoading && <div className="route-loading" role="status" aria-live="polite"><BrandLoadingIndicator label="Loading product details…" /></div>}
        {activeNav === 'shop' && selectedProduct && <ProductDetailsPage
          key={selectedProduct.slug}
          product={selectedProduct}
          products={catalog}
          checkoutSettings={checkoutSettings}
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
            {search.trim() ? (
              <ProductSection
                products={filteredProducts}
                category={category}
                search={search}
                sortBy={sortBy}
                dealsOnly={dealsOnly}
                loading={catalogLoading}
                searchLoading={searchLoading}
                loadingMore={loadingMore}
                loadMoreError={loadMoreError}
                totalProducts={search.trim() || category !== 'All Products' ? searchPageInfo.total : catalogPageInfo.total}
                canLoadMore={searchPageInfo.page < searchPageInfo.pages}
                error={searchError}
                comparison={comparison}
                wishlist={wishlist}
                isCartReady={!authLoading}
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
            ) : <>
              <HomeCategoryCarousel
                categories={homeCategories}
                products={catalog}
                category={category}
                loading={homeCategoriesLoading}
                error={homeCategoriesError || categoryError}
                onSelectCategory={selectCategory}
              />
              <DiscountCarousel
                slides={carouselSlides}
                loading={carouselLoading}
                error={carouselError}
                onAction={handleCampaignAction}
                canEdit={isAdmin}
                onEdit={openCarouselManager}
              />
              {specialCarouselSettings.enabled && <SpecialForYouCarousel
                products={specialProducts}
                title={specialCarouselSettings.title}
                itemCount={specialCarouselSettings.itemCount}
                slideDelay={specialCarouselSettings.slideDelay}
                animationSpeed={specialCarouselSettings.animationSpeed}
                loading={catalogLoading || specialCarouselQuery.isLoading}
                canEdit={isAdmin}
                onEdit={openSpecialCarouselManager}
                onOpen={openProduct}
              />}
              <ProductSection
                products={filteredProducts}
                category={category}
                search={search}
                sortBy={sortBy}
                dealsOnly={dealsOnly}
                loading={catalogLoading}
                searchLoading={searchLoading}
                loadingMore={loadingMore}
                loadMoreError={loadMoreError}
                totalProducts={category !== 'All Products' ? searchPageInfo.total : catalogPageInfo.total}
                canLoadMore={category !== 'All Products'
                  ? searchPageInfo.page < searchPageInfo.pages
                  : catalogPageInfo.page < catalogPageInfo.pages}
                error={category !== 'All Products' ? searchError : catalogError}
                comparison={comparison}
                wishlist={wishlist}
                isCartReady={!authLoading}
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
            </>}

            <section className="trust-row">
              <div><span className="trust-icon"><Truck size={17} /></span><span><b>Delivery across Bangladesh</b><small>{checkoutSettings ? checkoutSettings.deliveryCharge ? 'Delivery charge shown before placing your order.' : 'No delivery fee is added to order totals.' : 'Delivery fees are shown before checkout.'}</small></span></div>
              <div><span className="trust-icon"><ShieldCheck size={17} /></span><span><b>{checkoutSettings?.paymentMethods?.includes('cod') ? 'Cash on delivery' : checkoutSettings?.paymentMethods?.includes('bkash') ? 'Secure bKash payment' : 'Flexible payment options'}</b><small>{checkoutSettings?.paymentMethods?.includes('cod') ? 'Pay when your order arrives.' : checkoutSettings?.paymentMethods?.includes('bkash') ? 'Online payment is verified securely.' : 'See available methods at checkout.'}</small></span></div>
              <div><span className="trust-icon"><BadgeCheck size={17} /></span><span><b>Verified delivery</b><small>Delivery completion uses a one-time code.</small></span></div>
              <div><span className="trust-icon"><Heart size={17} /></span><span><b>7-day returns</b><small>Request a return within seven days.</small></span></div>
            </section>
          </>
        )}
        {activeNav === 'orders' && <OrdersView tracking={tracking} setTracking={setTracking} token={token} onNotify={notify} />}
        {activeNav === 'wallet' && <WalletView token={token} onNotify={notify} onSignIn={() => navigateToAuth('login')} />}
        {activeNav === 'account' && <AccountDashboard token={token} user={user} wishlistCount={wishlist.length}
          onUserUpdated={(updatedUser) => setSession(token, updatedUser)}
          onSignIn={() => navigateToAuth('login')} onSignOut={async () => {
            try { await signOutFirebase(); } catch (error) { notify(authErrorMessage(error)); }
            clearSession();
            setActiveNav('shop');
            navigate('/', { replace: true });
          }}
          onNotify={notify} />}
        {activeNav === 'policy' && <PolicyPage page={policyPage} onBack={() => selectNav('shop')} onNavigatePolicy={navigatePolicy} />}
        {isAdmin && activeNav === 'admin' && <AdminView
          products={catalog}
          token={token}
          section={adminSection}
          detailId={adminDetailId}
          slides={carouselSlides}
          categories={availableCategories.filter((item) => item !== 'All Products')}
          onNavigateSection={navigateAdminSection}
          onCarouselSaved={saveCarouselSlides}
          onCategoriesSaved={setHomeCategories}
          onNotify={notify}
          onProductSaved={syncSavedProduct}
          onUploadImage={(file) => uploadAdminImage(file, token)}
          onCheckoutSettingsSaved={() => queryClient.invalidateQueries({ queryKey: ['checkout-settings'] })}
          onSpecialCarouselSaved={() => {
            queryClient.invalidateQueries({ queryKey: ['special-carousel'] });
            queryClient.invalidateQueries({ queryKey: ['products'] });
            queryClient.invalidateQueries({ queryKey: ['cart-products'] });
          }}
        />}
        </>}
        </main>

        {activeNav !== 'admin' && <StoreFooter onSelectNav={selectNav} onNavigatePolicy={navigatePolicy} checkoutSettings={checkoutSettings} />}
      </div>

      <AnimatePresence>{cartOpen && <CartDrawer
        cart={activeCart}
        subtotal={subtotal}
        settings={checkoutSettings}
        loading={checkoutSettingsQuery.isLoading}
        error={checkoutSettingsQuery.error?.message || ''}
        onClose={() => setCartOpen(false)}
        onQuantity={changeQuantity}
        onCheckout={() => { setCartOpen(false); setCheckoutOpen(true); }}
      />}</AnimatePresence>
      <AnimatePresence>{compareOpen && <CompareModal items={catalog.filter((product) => comparison.includes(product.id))} onClose={() => setCompareOpen(false)} onRemove={toggleCompare} />}</AnimatePresence>
      <AnimatePresence>{checkoutOpen && <CheckoutFlow
        cart={activeCart}
        subtotal={subtotal}
        settings={checkoutSettings}
        settingsLoading={checkoutSettingsQuery.isLoading}
        settingsError={checkoutSettingsQuery.error?.message || ''}
        token={token}
        user={user}
        onClose={() => setCheckoutOpen(false)}
        onSignIn={() => { setCheckoutOpen(false); navigateToAuth('login'); }}
        onComplete={(order) => {
          clearCart();
          setCheckoutOpen(false);
          setOrderSuccessPreview(order);
          setOrderCount((count) => count + 1);
          navigate(`/order-success?code=${encodeURIComponent(order.code)}`);
        }}
        onError={notify}
        onRefreshCart={() => queryClient.invalidateQueries({ queryKey: ['cart-products'] })}
      />}</AnimatePresence>
      <AnimatePresence>{toast && <motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 15 }}><Check size={16} />{toast}</motion.div>}</AnimatePresence>
    </div>
  );
}

function FixedSidebar({
  activeNav, policyPage, dealsOnly, collapsed, open, isAdmin, theme, onToggleCollapsed, onToggleTheme,
  onClose, onSelectNav, onSelectDeals, onOpenAccount, onNavigatePolicy,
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
          <BrandLogo />
        </button>
        <button className="sidebar-collapse" type="button" onClick={onToggleCollapsed} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}>
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
        <button className="sidebar-close" type="button" onClick={onClose} aria-label="Close navigation"><X size={18} /></button>
      </div>
      <div className="sidebar-scroll">
        <span className="sidebar-group-label">SHOP</span>
        <button className={`sidebar-link sidebar-deals ${activeNav === 'shop' && dealsOnly ? 'active' : ''}`} type="button" title="Hot items and discounts" aria-current={activeNav === 'shop' && dealsOnly ? 'page' : undefined} onClick={() => choose(onSelectDeals)}>
          <Zap size={17} /><span className="sidebar-link-copy">Hot items / discounts</span><span className="sidebar-hot">HOT</span>
        </button>
        <span className="sidebar-group-label">YOUR ACCOUNT</span>
        <button className={`sidebar-link ${activeNav === 'account' ? 'active' : ''}`} type="button" title="Customer profile" aria-current={activeNav === 'account' ? 'page' : undefined} onClick={() => choose(onOpenAccount)}>
          <UserRound size={17} /><span className="sidebar-link-copy">Customer profile</span>
        </button>
        <button className={`sidebar-link ${activeNav === 'orders' ? 'active' : ''}`} type="button" title="Your orders" aria-current={activeNav === 'orders' ? 'page' : undefined} onClick={() => choose(() => onSelectNav('orders'))}>
          <Package size={17} /><span className="sidebar-link-copy">Your orders</span>
        </button>
        <button className={`sidebar-link ${activeNav === 'wallet' ? 'active' : ''}`} type="button" title="My wallet" aria-current={activeNav === 'wallet' ? 'page' : undefined} onClick={() => choose(() => onSelectNav('wallet'))}>
          <Wallet size={17} /><span className="sidebar-link-copy">My wallet</span>
        </button>
        <button className={`sidebar-link ${activeNav === 'policy' && policyPage === 'shipping' ? 'active' : ''}`} type="button" title="Delivery details" aria-current={activeNav === 'policy' && policyPage === 'shipping' ? 'page' : undefined} onClick={() => choose(() => onNavigatePolicy('shipping'))}>
          <Truck size={17} /><span className="sidebar-link-copy">Delivery details</span>
        </button>
        <span className="sidebar-group-label">ABOUT BAZAR MAX</span>
        <button className={`sidebar-link ${activeNav === 'policy' && policyPage === 'about' ? 'active' : ''}`} type="button" title="About us" aria-current={activeNav === 'policy' && policyPage === 'about' ? 'page' : undefined} onClick={() => choose(() => onNavigatePolicy('about'))}>
          <BadgeCheck size={17} /><span className="sidebar-link-copy">About us</span>
        </button>
        <button className={`sidebar-link ${activeNav === 'policy' && policyPage === 'terms' ? 'active' : ''}`} type="button" title="Terms and conditions" aria-current={activeNav === 'policy' && policyPage === 'terms' ? 'page' : undefined} onClick={() => choose(() => onNavigatePolicy('terms'))}>
          <ShieldCheck size={17} /><span className="sidebar-link-copy">Terms and conditions</span>
        </button>
        {isAdmin && <button className={`sidebar-link ${activeNav === 'admin' ? 'active' : ''}`} type="button" title="Admin dashboard" aria-current={activeNav === 'admin' ? 'page' : undefined} onClick={() => choose(() => onSelectNav('admin'))}>
          <LayoutDashboard size={17} /><span className="sidebar-link-copy">Admin dashboard</span>
        </button>}
        <div className="sidebar-theme-controls" role="group" aria-label="Color theme">
          <button className={theme === 'light' ? 'active' : ''} type="button" aria-label="Light mode" aria-pressed={theme === 'light'} onClick={() => theme !== 'light' && onToggleTheme()}>
            <Sun size={16} /><span>Light mode</span>
          </button>
          <button className={theme === 'dark' ? 'active' : ''} type="button" aria-label="Dark mode" aria-pressed={theme === 'dark'} onClick={() => theme !== 'dark' && onToggleTheme()}>
            <Moon size={16} /><span>Dark mode</span>
          </button>
        </div>
        <div className="sidebar-highlight">
          <span className="sidebar-highlight-icon"><Truck size={16} /></span>
          <span><b>Across Bangladesh</b><small>Clear checkout and delivery updates.</small></span>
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
  activeNav, mobileNavOpen, search, searchOpen, suggestions, orderCount, isAdmin,
  cartCount, theme, user, onToggleMenu, onSelectNav, onSubmitSearch,
  onSearchChange, onSearchFocus, onSearchBlur, onClearSearch, onSuggestionSelect,
  onToggleTheme, onOpenAccount, onOpenCart,
}) {
  return <header className="site-header">
    <div className="header-main">
      <button className="mobile-menu icon-button" aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileNavOpen} onClick={onToggleMenu}>{mobileNavOpen ? <X size={20} /> : <Menu size={20} />}</button>
      <button className="brand" onClick={() => onSelectNav('shop')} aria-label="BazarMax home">
        <BrandLogo />
      </button>
      <nav className="main-nav" aria-label="Main navigation">
        {navItems.filter((item) => item.id !== 'admin' || isAdmin).map((item) => <button key={item.id} className={activeNav === item.id ? 'nav-link active' : 'nav-link'} onClick={() => onSelectNav(item.id)}>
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
        {!user && <button className="header-login-button" type="button" onClick={onOpenAccount}>Login <ArrowRight size={14} /></button>}
        <button className="bag-button" onClick={onOpenCart} aria-label={`Shopping bag, ${cartCount} items`}>
          <ShoppingCart size={18} fill="currentColor" /><span>Bag</span><b aria-label={`${cartCount} items`}>{cartCount}</b>
        </button>
      </div>
    </div>
  </header>;
}

function DiscountCarousel({ slides, loading, error, onAction, canEdit = false, onEdit }) {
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
    {loading && <p className="carousel-fetch-status" role="status"><BrandLoadingIndicator label="Updating promotions…" /></p>}
    {error && !loading && <p className="carousel-fetch-status carousel-fetch-error" role="alert">Showing saved promotions. {error}</p>}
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
  products: catalog, category, search, sortBy, dealsOnly, loading, searchLoading, loadingMore, loadMoreError,
  totalProducts, canLoadMore, error, isCartReady,
  comparison, wishlist, onSortChange, onClearSearch, onClearDeals,
  onCompare, onClearComparison, onLove, onCompareProduct, onAdd, onOpen, onLoadMore,
}) {
  return <section className="discover-section" id="discover">
    <div className="section-heading">
      <div><div className="eyebrow"><span /> THE GOOD STUFF</div><h2>Finds worth <em>keeping.</em></h2></div>
      <span className="catalog-count">{catalog.length}{!dealsOnly && totalProducts > catalog.length ? ` of ${totalProducts}` : ''} {catalog.length === 1 ? 'find' : 'finds'}</span>
    </div>
    <div className="product-toolbar">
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
    {(loading || searchLoading) && !catalog.length && <div className="catalog-state" role="status" aria-live="polite"><BrandLoadingIndicator label={searchLoading ? 'Searching for your finds…' : 'Finding the good stuff…'} /></div>}
    {error && !loading && <div className="catalog-state catalog-error" role="alert"><b>We couldn’t refresh the {search || category !== 'All Products' ? 'results' : 'catalog'}.</b><span>{error}{catalog.length ? ' Showing the available products for now.' : ''}</span></div>}
    {(!!catalog.length || loading || searchLoading || loadingMore) && <div className="product-grid">
      {catalog.map((product, index) => <ProductCard key={product.id} product={product} index={index} isLoved={wishlist.includes(product.id)} isCompared={comparison.includes(product.id)} isCartReady={isCartReady} onLove={() => onLove(product.id)} onCompare={() => onCompareProduct(product.id)} onAdd={() => onAdd(product)} onOpen={() => onOpen(product)} />)}
      {Array.from({ length: loadingMore ? 4 : searchLoading ? (catalog.length ? 4 : 8) : loading && !catalog.length ? 8 : loading ? 4 : 0 }, (_, index) => <ProductCardSkeleton key={`skeleton-${index}`} />)}
    </div>}
    {!catalog.length && !loading && !searchLoading && !error && <div className="empty-search"><Search size={25} /><b>No little treasures found</b><span>Try another search, category, or sort.</span></div>}
    {loadMoreError && <div className="data-state data-state-error" role="alert"><span>More products couldn’t be loaded after automatic retries: {loadMoreError}</span></div>}
    {canLoadMore && !searchLoading && <div className="catalog-load-more">
      <span>{loadingMore ? 'Bringing in the next shelf…' : `${catalog.length} finds in view${!dealsOnly && totalProducts > catalog.length ? ` · ${totalProducts - catalog.length} more in the shop` : ''}`}</span>
      <button className="button button-outline" type="button" onClick={onLoadMore} disabled={loadingMore}>
        {loadingMore ? <><span className="loading-dot" /> Loading…</> : <>Load More (30) <ArrowRight size={15} /></>}
      </button>
    </div>}
  </section>;
}

function HomeCategoryCarousel({ categories, products, category, loading, error, onSelectCategory }) {
  const visibleCategories = categories.filter((item) => item.visible);
  const imageForCategory = (item) => item.image
    || products.find((product) => displayCategoryName(product.category) === item.category)?.image
    || CORE_CATEGORY_IMAGES[item.category]
    || CORE_CATEGORY_IMAGES.Electronics;
  return <nav className="secondary-category-bar" aria-label="Shop by category">
      {loading && !visibleCategories.length && <div className="category-loading" role="status" aria-live="polite"><BrandLoadingIndicator label="Loading categories…" /></div>}
      {error && !visibleCategories.length && <p className="category-load-error" role="alert">Categories could not be refreshed. {error}</p>}
      {!!visibleCategories.length && <div className="secondary-category-track">
        <button
          className={`secondary-category-item ${category === 'All Products' ? 'active' : ''}`}
          type="button"
          onClick={() => onSelectCategory('All Products')}
          aria-current={category === 'All Products' ? 'true' : undefined}
        >
          <span className="secondary-category-icon"><ShoppingBag size={15} /></span>
          <span>All</span>
        </button>
        {visibleCategories.map((item) => <button
          className={`secondary-category-item ${category === item.category ? 'active' : ''}`}
          key={item.category}
          type="button"
          onClick={() => onSelectCategory(item.category)}
          aria-label={`Shop ${item.title}`}
          aria-current={category === item.category ? 'true' : undefined}
        >
          <img src={imageForCategory(item)} alt="" loading="lazy" />
          <span>{item.title}</span>
        </button>)}
      </div>}
  </nav>;
}

function BrandLoadingIndicator({ label }) {
  return <span className="brand-loading-indicator">
    <img src="/logo.svg" alt="" aria-hidden="true" />
    <span>{label}</span>
  </span>;
}

function ProductCardSkeleton() {
  return <div className="product-card-skeleton" aria-hidden="true">
    <div className="skeleton-media" />
    <div className="skeleton-copy"><i /><i /><i /><b /></div>
  </div>;
}

function ProductCard({ product, index, isLoved, isCompared, isCartReady = true, onLove, onCompare, onAdd, onOpen }) {
  const [mediaIndex, setMediaIndex] = useState(0);
  const savedCartQuantity = useSelector((state) => state.commerce.cart
    .find((item) => item.id === product.id)?.quantity || 0);
  const cartQuantity = isCartReady ? savedCartQuantity : 0;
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
        <button className="add-to-cart-button" type="button" onClick={onAdd} aria-label={`${product.name}, ${cartQuantity} in bag. Add one more.`}>
          <Plus size={15} /> {cartQuantity ? `In bag · ${cartQuantity}` : 'Add to bag'}
        </button>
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
  products: catalog, token, section, detailId, slides, categories,
  onNavigateSection, onCarouselSaved, onCategoriesSaved, onNotify, onCheckoutSettingsSaved, onSpecialCarouselSaved,
  onProductSaved, onUploadImage,
}) {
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
  const [specialCarouselProductIds, setSpecialCarouselProductIds] = useState([]);
  const request = (path, options = {}) => apiRequest(path, { ...options, token });

  const loadAdminData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [stats, listing, orders, schemas] = await Promise.all([
        request('/admin/analytics'),
        request('/admin/products'),
        request('/admin/orders'),
        request('/admin/category-schemas'),
      ]);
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
      const { product: updated } = await request(`/admin/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      });
      setAdminProducts((current) => current.map((item) => item.id === product.id ? productFromApi(updated) : item));
      onProductSaved(updated, false, product);
      onNotify(`${product.name} updated.`);
    } catch (error) {
      onNotify(error.message);
    }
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
    } catch (error) {
      onNotify(error.message);
    }
  };
  const addProductToSpecialCarousel = async (product) => {
    try {
      const { alreadyAdded } = await request('/admin/special-carousel/items', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id }),
      });
      setSpecialCarouselProductIds((current) => current.includes(product.id) ? current : [...current, product.id]);
      onSpecialCarouselSaved();
      onNotify(alreadyAdded ? `${product.name} is already in Special for You.` : `${product.name} added to Special for You.`);
    } catch (error) {
      onNotify(error.message);
    }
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
  const updateOrder = async (order, changes) => {
    try {
      const { order: updated } = await request(`/admin/orders/${encodeURIComponent(order.code)}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      });
      const nextOrder = { ...order, ...updated, user: order.user, items: order.items, shippingAddress: order.shippingAddress };
      setAdminOrders((current) => current.map((item) => item.code === order.code ? nextOrder : item));
      onNotify(`${order.code} updated.`);
      return nextOrder;
    } catch (error) {
      onNotify(error.message);
      throw error;
    }
  };
  const verifyDelivery = async (order, otp) => {
    try {
      const { order: updated, cashback } = await request(`/orders/${encodeURIComponent(order.code)}/verify-delivery`, {
        method: 'POST',
        body: JSON.stringify({ otp }),
      });
      const nextOrder = { ...order, ...updated, user: order.user, items: order.items, shippingAddress: order.shippingAddress };
      setAdminOrders((current) => current.map((item) => item.code === order.code ? nextOrder : item));
      onNotify(`Delivery verified. ৳${cashback.toLocaleString()} cashback credited.`);
      return nextOrder;
    } catch (error) {
      onNotify(error.message);
      throw error;
    }
  };
  useEffect(() => {
    if (!token) setAdminProducts(catalog);
  }, [token, catalog]);
  useEffect(() => {
    if (!token || section !== 'Products') return undefined;
    let active = true;
    apiRequest('/admin/special-carousel', { token })
      .then(({ items }) => {
        if (active) setSpecialCarouselProductIds(items.map((item) => String(item.product._id || item.product.id)));
      })
      .catch((error) => { if (active) onNotify(error.message); });
    return () => { active = false; };
  }, [token, section]);
  useEffect(() => {
    if (!token) return undefined;
    if (!analytics) loadAdminData().catch((error) => onNotify(error.message));
    const timer = setInterval(() => loadAdminData().catch((error) => onNotify(error.message)), 30000);
    return () => clearInterval(timer);
  }, [token]);

  const revenueChange = analytics?.previousMonthlyRevenue
    ? Math.round(((analytics.monthlyRevenue - analytics.previousMonthlyRevenue) / analytics.previousMonthlyRevenue) * 100)
    : analytics?.monthlyRevenue ? 100 : 0;
  const monthlyProgress = Math.min(100, Math.max(0, revenueChange));
  const chart30Days = buildAdminRevenueChart(analytics?.dailyRevenue || [], 30);
  const chart7Days = buildAdminRevenueChart(analytics?.weeklyRevenue || [], 7);
  const paymentTotal = (analytics?.paymentMethods || []).reduce((total, method) => total + method.orders, 0);
  const pageTitle = detailId ? (section === 'Users' ? 'Customer details' : 'Order details') : section;

  return <section className="admin-page" aria-labelledby="admin-dashboard-title">
    <header className="admin-dashboard-heading">
      <div><span>BAZAR MAX · ADMINISTRATION</span><h1 id="admin-dashboard-title">{pageTitle}</h1></div>
      {loading && <span className="admin-sync-status" role="status"><span className="loading-dot" /> Updating dashboard data</span>}
    </header>
    <nav className="admin-tabs" aria-label="Admin dashboard sections">
      {ADMIN_SECTIONS.map((item) => <button
        type="button"
        key={item}
        className={section === item ? 'active' : ''}
        aria-current={section === item ? 'page' : undefined}
        onClick={() => onNavigateSection(item)}
      >{item}</button>)}
    </nav>
    {loadError && <div className="data-state data-state-error" role="alert">
      <span>{loadError}</span>
      <button className="button button-outline" type="button" disabled={loading} onClick={() => loadAdminData().catch((error) => onNotify(error.message))}>
        {loading ? 'Refreshing…' : 'Retry loading'}
      </button>
    </div>}
    {loading && !analytics && <div className="data-state" role="status"><span className="loading-spinner" /> Loading administrator data…</div>}

    {section === 'Overview' && analytics && <div className="admin-overview">
      <div className="metric-grid">
        <Metric label="Sales today" value={formatPrice(analytics.todaySales)} change="verified payments" icon={Wallet} />
        <Metric label="Monthly revenue" value={formatPrice(analytics.monthlyRevenue)} change="month to date" icon={ArrowUpRight} />
        <Metric label="Orders this month" value={analytics.monthlyOrderVolume.toLocaleString()} change="all statuses" icon={Package} />
        <Metric label="Visible products" value={adminProducts.filter((product) => product.visible !== false).length.toLocaleString()} change="storefront catalog" icon={Sparkles} />
      </div>
      <section className="monthly-progress-card">
        <div><span>MONTHLY REVENUE PROGRESS</span><b>{revenueChange >= 0 ? '+' : ''}{revenueChange}% <small>vs same period last month</small></b></div>
        <div className="monthly-progress-track" aria-label={`${monthlyProgress}% progress compared with last month`}><span style={{ width: `${monthlyProgress}%` }} /></div>
        <p>{formatPrice(analytics.monthlyRevenue)} this month <span>Previous period: {formatPrice(analytics.previousMonthlyRevenue)}</span></p>
      </section>
      <div className="admin-overview-grid">
        <AdminRevenueChart title="Last 30 days" data={chart30Days} description="Paid order revenue by day" gradientId="revenue30" />
        <AdminRevenueChart title="Last 7 days" data={chart7Days} description="Daily sales this week" gradientId="revenue7" />
        <section className="payment-distribution-card">
          <div className="chart-heading"><div><span>PAYMENT CHANNELS · 30 DAYS</span><h3>Payment distribution</h3></div></div>
          {paymentTotal ? <div className="payment-distribution-list">{analytics.paymentMethods.map((method) => {
            const percentage = Math.round((method.orders / paymentTotal) * 100);
            return <div className="payment-distribution-row" key={method._id}>
              <div><b>{paymentMethodLabel(method._id)}</b><span>{method.orders} orders · {formatPrice(method.revenue)}</span></div>
              <strong>{percentage}%</strong>
              <span className="payment-distribution-track"><i style={{ width: `${percentage}%` }} /></span>
            </div>;
          })}</div> : <p className="empty-search">Payment activity will appear here.</p>}
        </section>
        <div className="top-products">
          <div className="chart-heading"><div><span>PRODUCT SPOTLIGHT</span><h3>Top sellers</h3></div><button type="button" onClick={() => onNavigateSection('Products')}>Manage products <ArrowRight size={13} /></button></div>
          {(analytics.topProducts || []).map((item, index) => {
            const product = adminProducts.find((entry) => entry.id === item._id);
            return <button className="spotlight-row" key={item._id} onClick={async () => {
              try {
                const growth = await request(`/admin/products/${item._id}/analytics`);
                setAnalyticsProduct({
                  ...productFromApi(growth.product),
                  sold: growth.totalUnitsSold,
                  stock: growth.inventory,
                  interestHistory: growth.interest.map((point) => ({ day: point._id.slice(5), interest: point.views })),
                });
              } catch (error) {
                onNotify(error.message);
              }
            }}>
              <span className="spotlight-rank">0{index + 1}</span><img src={product?.image || ''} alt="" />
              <span><b>{item.name}</b><small>{item.unitsSold} sold · {item.stock} in stock</small></span>
              <strong>{item.unitsSold}<ArrowUpRight size={12} /></strong>
            </button>;
          })}
        </div>
      </div>
      {analyticsProduct && <ProductGrowth product={analyticsProduct} onClose={() => setAnalyticsProduct(null)} />}
      <div className="admin-footnote"><ShieldCheck size={15} /> Sales analytics include verified paid orders.</div>
    </div>}

    {section === 'Users' && (detailId
      ? <AdminUserDetail token={token} userId={detailId} onBack={() => onNavigateSection('Users')} onViewOrder={(code) => onNavigateSection('Orders', code)} />
      : <AdminUsersView token={token} onViewUser={(id) => onNavigateSection('Users', id)} />)}
    {section === 'Orders' && (detailId
      ? <AdminOrderDetail
        token={token}
        orderCode={detailId}
        onBack={() => onNavigateSection('Orders')}
        onUpdate={updateOrder}
        onVerifyDelivery={verifyDelivery}
      />
      : <AdminOrdersView orders={adminOrders} onViewOrder={(code) => onNavigateSection('Orders', code)} onUpdate={updateOrder} onVerifyDelivery={verifyDelivery} />)}

    {section === 'Products' && <div className="inventory-card">
      <div className="inventory-heading">
        <div><h3>Product catalog</h3><span>Manage product details, pricing, availability, and private sourcing records.</span></div>
        <div className="inventory-heading-actions">
          <button className="button button-outline" type="button" onClick={() => { setEditingProduct(null); setAddProductOpen((open) => !open); }}><Plus size={14} /> Add product</button>
        </div>
      </div>
      {(addProductOpen || editingProduct) && <AdminProductForm
        key={editingProduct?.id || 'new-product'}
        product={editingProduct}
        categorySchemas={categorySchemas}
        onUploadImage={onUploadImage}
        onCancel={() => { setAddProductOpen(false); setEditingProduct(null); }}
        onSave={(payload) => saveProduct(payload, editingProduct)}
      />}
      <div className="inventory-table">
        <div className="inventory-row inventory-labels"><span>PRODUCT</span><span>PRICE</span><span>STOCK</span><span>UNITS SOLD</span><span>VISIBILITY</span></div>
        {adminProducts.map((product) => <div className="inventory-row" key={product.id}>
          <button className="inventory-product" type="button" onClick={() => { setAddProductOpen(false); setEditingProduct(product); }}>
            <img src={product.image} alt="" /><span><b>{product.name}</b><small>{product.category}</small></span>
          </button>
          <label className="inventory-edit"><span className="sr-only">Price for {product.name}</span><input type="number" min="1" defaultValue={product.price} onBlur={(event) => { const price = Number(event.target.value); if (price > 0 && price !== product.price) patchProduct(product, { price }); }} /><small>৳</small></label>
          <label className="inventory-edit"><span className="sr-only">Stock for {product.name}</span><input type="number" min="0" defaultValue={product.stock} onBlur={(event) => { const stock = Number(event.target.value); if (stock >= 0 && stock !== product.stock) patchProduct(product, { stock }); }} /><small>units</small></label>
          <span>{product.sold}<small>total sold</small></span>
          <div className="inventory-actions">
            <button className="sale-toggle" type="button" onClick={() => { setAddProductOpen(false); setEditingProduct(product); }}>Edit details</button>
            <button
              className="sale-toggle"
              type="button"
              disabled={product.visible === false || product.stock < 1 || specialCarouselProductIds.includes(product.id)}
              onClick={() => addProductToSpecialCarousel(product)}
            >{specialCarouselProductIds.includes(product.id) ? 'In Special for You' : <><Sparkles size={12} /> Add to Carousel</>}</button>
            <button className={product.visible === false ? 'visibility-toggle off' : 'visibility-toggle'} type="button" onClick={() => patchProduct(product, { visible: product.visible === false })}><i />{product.visible === false ? 'Hidden' : 'Visible'}</button>
            <button className="sale-toggle" type="button" onClick={() => { const startsAt = new Date(); const endsAt = new Date(Date.now() + 60 * 60 * 1000); const active = !product.flashSale?.active; const price = Math.max(1, Math.floor(product.price * 0.9)); patchProduct(product, { flashSale: { active, price, startsAt, endsAt } }); }}>{product.flashSale?.active ? 'Pause sale' : 'Flash sale'}</button>
            <button className="sale-toggle" type="button" onClick={() => deleteProduct(product)}>Delete</button>
          </div>
        </div>)}
        {!adminProducts.length && <p className="empty-search">No products in the catalog yet.</p>}
      </div>
    </div>}

    {section === 'Categories' && <div className="admin-category-management">
      <div className="admin-section-intro"><h2>Store categories</h2><p>Manage the storefront category cards and the product attributes available for each category.</p></div>
      <HomeCategoryManager token={token} onNotify={onNotify} onUploadImage={onUploadImage} onSaved={onCategoriesSaved} />
      <CategorySchemaManager schemas={categorySchemas} onSave={saveCategorySchema} onDelete={deleteCategorySchema} />
    </div>}
    {section === 'Carousel Manager' && <CarouselManagerPage
      token={token}
      slides={slides}
      categories={categories}
      onSaved={onCarouselSaved}
      onNotify={onNotify}
      onUploadImage={onUploadImage}
    />}
    {section === 'Special Carousel' && <SpecialCarouselManager
      token={token}
      onNotify={onNotify}
      onUploadImage={onUploadImage}
      onSaved={(product) => {
        if (product) {
          const updated = productFromApi(product);
          setAdminProducts((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item));
        }
        onSpecialCarouselSaved();
      }}
    />}
    {section === 'Checkout Settings' && <AdminCheckoutSettings token={token} onNotify={onNotify} onSaved={onCheckoutSettingsSaved} />}
  </section>;
}

function AdminCheckoutSettings({ token, onNotify, onSaved }) {
  const [settings, setSettings] = useState({
    deliveryChargeEnabled: false,
    deliveryCharge: 0,
    codEnabled: true,
    bkashEnabled: false,
  });
  const [bkashConfigured, setBkashConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest('/admin/checkout-settings', { token })
      .then(({ settings: result, bkashConfigured: configured }) => {
        if (!active) return;
        setSettings(result);
        setBkashConfigured(configured);
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const result = await apiRequest('/admin/checkout-settings', {
        method: 'PUT',
        token,
        body: JSON.stringify(settings),
      });
      setSettings(result.settings);
      setBkashConfigured(result.bkashConfigured);
      onSaved();
      onNotify('Checkout settings saved.');
    } catch (saveError) {
      setError(saveError.message);
      onNotify(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="data-state" role="status"><span className="loading-spinner" /> Loading checkout settings…</div>;
  return <section className="checkout-settings-page">
    <div className="admin-section-intro"><h2>Checkout and payment</h2><p>Set the delivery fee and choose which payment methods customers can use.</p></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <form className="checkout-settings-form" onSubmit={save}>
      <label className="checkout-setting-row">
        <span><b>Delivery charge</b><small>Toggle this off to offer free delivery.</small></span>
        <input type="checkbox" checked={settings.deliveryChargeEnabled} onChange={(event) => setSettings((current) => ({ ...current, deliveryChargeEnabled: event.target.checked }))} />
      </label>
      <label className="checkout-setting-row checkout-charge-field">
        <span><b>Fixed delivery fee</b><small>Amount added to each order in BDT.</small></span>
        <input type="number" min="0" max="100000" step="1" value={settings.deliveryCharge} onChange={(event) => setSettings((current) => ({ ...current, deliveryCharge: Math.max(0, Number(event.target.value) || 0) }))} disabled={!settings.deliveryChargeEnabled} />
      </label>
      <label className="checkout-setting-row">
        <span><b>Cash on delivery (COD)</b><small>Collect payment when the customer receives the order.</small></span>
        <input type="checkbox" checked={settings.codEnabled} onChange={(event) => setSettings((current) => ({ ...current, codEnabled: event.target.checked }))} />
      </label>
      <label className="checkout-setting-row">
        <span><b>bKash online checkout</b><small>{bkashConfigured ? 'Customers are redirected to bKash for verified payment.' : 'Configure bKash credentials and public HTTPS URLs in backend environment secrets to enable.'}</small></span>
        <input type="checkbox" checked={settings.bkashEnabled} disabled={!bkashConfigured && !settings.bkashEnabled} onChange={(event) => setSettings((current) => ({ ...current, bkashEnabled: event.target.checked }))} />
      </label>
      {settings.bkashEnabled && <p className="checkout-setting-note">Order payment is marked complete only after the server verifies the bKash transaction.</p>}
      {!settings.codEnabled && !settings.bkashEnabled && <p className="form-error" role="alert">At least one payment method must remain enabled.</p>}
      <button className="button button-dark" type="submit" disabled={saving || (!settings.codEnabled && !settings.bkashEnabled)}>
        {saving ? 'Saving settings…' : 'Save checkout settings'} <Check size={15} />
      </button>
    </form>
  </section>;
}

function buildAdminRevenueChart(rows, days) {
  const revenueByDate = new Map(rows.map(({ _id, revenue }) => [_id, revenue]));
  const bangladeshNow = new Date(Date.now() + 6 * 60 * 60 * 1000);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.UTC(
      bangladeshNow.getUTCFullYear(),
      bangladeshNow.getUTCMonth(),
      bangladeshNow.getUTCDate() - (days - index - 1),
    ));
    const key = date.toISOString().slice(0, 10);
    return {
      day: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      sales: revenueByDate.get(key) || 0,
    };
  });
}

function paymentMethodLabel(method) {
  return ({ bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', wallet: 'Wallet', cod: 'Cash on delivery' })[method] || 'Other';
}

function AdminRevenueChart({ title, data, description, gradientId }) {
  const total = data.reduce((sum, day) => sum + day.sales, 0);
  return <section className="chart-card">
    <div className="chart-heading"><div><span>{description.toUpperCase()}</span><h3>{title}</h3></div></div>
    <div className="chart-legend"><i /> Revenue <strong>{formatPrice(total)}</strong><span>verified payments</span></div>
    <div className="chart"><ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 3, left: -25, bottom: 0 }}>
        <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#64896d" stopOpacity={0.19} /><stop offset="95%" stopColor="#64896d" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid vertical={false} stroke="#e9ede8" strokeDasharray="3 5" />
        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#9aa39a', fontSize: 11 }} minTickGap={20} />
        <Tooltip formatter={(value) => [formatPrice(value), 'Revenue']} />
        <Area type="monotone" dataKey="sales" stroke="#64896d" strokeWidth={2.6} fill={`url(#${gradientId})`} />
      </AreaChart>
    </ResponsiveContainer></div>
  </section>;
}

function AdminUsersView({ token, onViewUser }) {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [createdWithin, setCreatedWithin] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page) });
    if (search.trim()) params.set('search', search.trim());
    if (createdWithin) params.set('createdWithin', createdWithin);
    const timer = setTimeout(() => {
      setLoading(true);
      setError('');
      apiRequest(`/admin/users?${params}`, { token, signal: controller.signal })
        .then((result) => { if (active) setData(result); })
        .catch((requestError) => { if (active) setError(requestError.message); })
        .finally(() => { if (active) setLoading(false); });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [token, search, createdWithin, page, retry]);

  const signupMetrics = data?.signups || { total: 0, today: 0, week: 0, month: 0 };
  return <section className="admin-user-management">
    <div className="metric-grid admin-signup-metrics">
      <Metric label="Customers" value={signupMetrics.total.toLocaleString()} change="registered accounts" icon={UserRound} />
      <Metric label="Signed up today" value={signupMetrics.today.toLocaleString()} change="since midnight" icon={Clock3} />
      <Metric label="This week" value={signupMetrics.week.toLocaleString()} change="new customers" icon={ArrowUpRight} />
      <Metric label="This month" value={signupMetrics.month.toLocaleString()} change="new customers" icon={CalendarDays} />
    </div>
    <div className="admin-list-toolbar">
      <label className="admin-search"><Search size={16} /><input value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} placeholder="Search name, email or phone" /></label>
      <div className="admin-date-filters" aria-label="Filter users by creation date">
        {[['', 'All time'], ['today', 'Today'], ['week', 'This week'], ['month', 'This month']].map(([value, label]) => <button type="button" key={value || 'all'} className={createdWithin === value ? 'active' : ''} aria-pressed={createdWithin === value} onClick={() => { setPage(1); setCreatedWithin(value); }}>{label}</button>)}
      </div>
    </div>
    {error && <div className="data-state data-state-error" role="alert"><span>{error}</span><button className="button button-outline" type="button" onClick={() => setRetry((current) => current + 1)}>Retry</button></div>}
    <div className="admin-data-table-wrap" aria-busy={loading}>
      <table className="admin-data-table">
        <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Favorite products</th><th>Signed up</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {(data?.users || []).map((customer) => <tr key={customer._id}>
            <td><b>{customer.name}</b></td>
            <td>{customer.email}</td>
            <td>{customer.phone || '—'}</td>
            <td>{customer.favoriteProducts?.length
              ? <span>{customer.favoriteProducts.slice(0, 2).map((product) => product.name).join(', ')}{customer.favoriteProducts.length > 2 ? ` +${customer.favoriteProducts.length - 2}` : ''}</span>
              : <span className="admin-muted">None saved</span>}</td>
            <td>{formatAdminDate(customer.createdAt)}</td>
            <td><button className="admin-view-button" type="button" onClick={() => onViewUser(customer._id)}>View <Eye size={14} /></button></td>
          </tr>)}
        </tbody>
      </table>
      {loading && <div className="admin-table-state" role="status"><span className="loading-spinner" /> Loading customers…</div>}
      {!loading && !error && !data?.users?.length && <div className="admin-table-state">No customers match this search.</div>}
    </div>
    {data?.total > 0 && <div className="admin-pagination"><span>{data.total.toLocaleString()} customers · page {data.page} of {data.pages}</span><div>
      <button className="button button-outline" type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</button>
      <button className="button button-outline" type="button" disabled={page >= data.pages || loading} onClick={() => setPage((current) => current + 1)}>Next</button>
    </div></div>}
  </section>;
}

function AdminUserDetail({ token, userId, onBack, onViewOrder }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    apiRequest(`/admin/users/${encodeURIComponent(userId)}`, { token, signal: controller.signal })
      .then((result) => { if (active) setDetail(result); })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [token, userId, retry]);
  if (loading) return <div className="data-state" role="status"><span className="loading-spinner" /> Loading customer profile…</div>;
  if (error) return <div className="data-state data-state-error" role="alert"><span>{error}</span><button className="button button-outline" type="button" onClick={() => setRetry((current) => current + 1)}>Retry</button><button className="button button-outline" type="button" onClick={onBack}>Back to users</button></div>;
  if (!detail) return null;
  const { user: customer, orders, orderCount } = detail;
  return <section className="admin-detail-page">
    <button className="admin-back-link" type="button" onClick={onBack}><ArrowRight className="back-arrow" size={15} /> Back to users</button>
    <div className="admin-detail-heading"><div><span>CUSTOMER PROFILE</span><h2>{customer.name}</h2><p>{customer.email}</p></div><span className="admin-detail-date">Joined {formatAdminDate(customer.createdAt)}</span></div>
    <div className="admin-detail-grid">
      <section className="admin-detail-card"><h3>Contact and account</h3><dl>
        <div><dt>Username</dt><dd>{customer.username || '—'}</dd></div>
        <div><dt>Phone</dt><dd>{customer.phone || '—'}</dd></div>
        <div><dt>Email verified</dt><dd>{customer.emailVerified ? 'Verified' : 'Not verified'}</dd></div>
        <div><dt>Last active</dt><dd>{customer.lastLoginAt ? formatAdminDate(customer.lastLoginAt) : '—'}</dd></div>
        <div><dt>Wallet balance</dt><dd>{formatPrice(customer.walletBalance || 0)}</dd></div>
      </dl></section>
      <section className="admin-detail-card"><h3>Favorite products <span>{customer.favoriteProducts?.length || 0}</span></h3>
        {customer.favoriteProducts?.length
          ? <ul className="admin-favorites-list">{customer.favoriteProducts.map((product) => <li key={product._id}><img src={product.images?.[0] || ''} alt="" /><span><b>{product.name}</b><small>{product.slug}</small></span></li>)}</ul>
          : <p className="admin-muted">This customer has not saved any products.</p>}
      </section>
      <section className="admin-detail-card admin-address-card"><h3>Delivery addresses</h3>
        {customer.addressBook?.length
          ? customer.addressBook.map((address, index) => <div className="admin-address-item" key={`${address._id || address.address}-${index}`}><b>{address.label || 'Address'}{address.isDefault ? ' · Default' : ''}</b><span>{address.recipient || customer.name} · {address.phone || customer.phone || 'No phone'}</span><p>{address.address}, {address.district}{address.postalCode ? ` ${address.postalCode}` : ''}</p></div>)
          : <p className="admin-muted">No saved delivery addresses.</p>}
      </section>
    </div>
    <section className="admin-detail-card admin-customer-orders"><div className="admin-detail-card-heading"><h3>Recent orders <span>{orderCount}</span></h3></div>
      {orders.length ? orders.map((order) => <button type="button" className="admin-customer-order" key={order.code} onClick={() => onViewOrder(order.code)}>
        <span><b>{order.code}</b><small>{formatAdminDate(order.createdAt)} · {order.items.length} items</small></span><span>{formatPrice(order.total)}</span><span className={`admin-status-chip status-${order.status}`}>{formatOrderStatus(order.status)}</span><ArrowRight size={15} />
      </button>) : <p className="admin-muted">This customer has no orders yet.</p>}
    </section>
  </section>;
}

function AdminOrdersView({ orders, onViewOrder, onUpdate, onVerifyDelivery }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deliveryOtps, setDeliveryOtps] = useState({});
  const filteredOrders = useMemo(() => orders.filter((order) => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [order.code, order.user?.name, order.user?.email, order.shippingAddress?.phone]
      .some((value) => String(value || '').toLowerCase().includes(query));
    return matchesSearch && (statusFilter === 'all' || order.status === statusFilter);
  }), [orders, search, statusFilter]);
  const update = (order, key, value) => onUpdate(order, { [key]: value }).catch(() => undefined);
  return <section className="admin-order-management">
    <div className="admin-list-toolbar">
      <label className="admin-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search order, customer or phone" /></label>
      <label className="admin-status-filter">Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
        <option value="all">All statuses</option>
        {['pending_payment', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'].map((status) => <option value={status} key={status}>{formatOrderStatus(status)}</option>)}
      </select></label>
    </div>
    <div className="inventory-card order-admin">
      <div className="inventory-heading"><div><h3>Order management</h3><span>{orders.length.toLocaleString()} recent orders · delivery completion is OTP protected.</span></div></div>
      {filteredOrders.map((order) => <article className="admin-order-row admin-order-table-row" key={order.code}>
        <button className="admin-order-link" type="button" onClick={() => onViewOrder(order.code)}>
          <b>{order.code}</b><small>{order.user?.name || order.shippingAddress?.recipient || 'Customer'} · {formatAdminDate(order.createdAt)}</small>
        </button>
        <span>{formatPrice(order.total)}<small>{paymentMethodLabel(order.paymentMethod)}</small></span>
        <label><span className="sr-only">Update status for {order.code}</span><select value={order.status} disabled={['delivered', 'cancelled'].includes(order.status)} onChange={(event) => update(order, 'status', event.target.value)}>
          <option value="pending_payment" disabled>Payment pending</option><option value="processing">Processing</option><option value="shipped">Shipped</option><option value="out_for_delivery">Out for delivery</option><option value="cancelled">Cancelled</option><option value="delivered" disabled>Delivered (OTP)</option>
        </select></label>
        <label><span className="sr-only">Payment status for {order.code}</span><select value={order.paymentStatus} onChange={(event) => update(order, 'paymentStatus', event.target.value)}>
          <option value="pending">Payment pending</option><option value="paid">Verified paid</option><option value="failed">Payment failed</option><option value="refunded" disabled>Refunded</option>
        </select></label>
        {order.status === 'out_for_delivery' ? <div className="delivery-verify">
          <input inputMode="numeric" maxLength="6" placeholder="6-digit OTP" aria-label={`Delivery OTP for ${order.code}`} value={deliveryOtps[order.code] || ''} onChange={(event) => setDeliveryOtps((current) => ({ ...current, [order.code]: event.target.value.replace(/\D/g, '').slice(0, 6) }))} />
          <button className="button button-dark" type="button" onClick={() => onVerifyDelivery(order, deliveryOtps[order.code] || '').then(() => setDeliveryOtps((current) => ({ ...current, [order.code]: '' }))).catch(() => undefined)}>Verify</button>
        </div> : <button className="admin-view-button" type="button" onClick={() => onViewOrder(order.code)}>Details <Eye size={14} /></button>}
      </article>)}
      {!filteredOrders.length && <p className="empty-search">{orders.length ? 'No orders match the selected filters.' : 'No orders have been placed yet.'}</p>}
    </div>
  </section>;
}

function AdminOrderDetail({ token, orderCode, onBack, onUpdate, onVerifyDelivery }) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [otp, setOtp] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    apiRequest(`/admin/orders/${encodeURIComponent(orderCode)}`, { token, signal: controller.signal })
      .then(({ order: result }) => { if (active) setOrder(result); })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [token, orderCode, retry]);
  if (loading) return <div className="data-state" role="status"><span className="loading-spinner" /> Loading order details…</div>;
  if (error && !order) return <div className="data-state data-state-error" role="alert"><span>{error}</span><button className="button button-outline" type="button" onClick={() => setRetry((current) => current + 1)}>Retry</button><button className="button button-outline" type="button" onClick={onBack}>Back to orders</button></div>;
  if (!order) return null;
  const update = async (changes) => {
    try {
      const updated = await onUpdate(order, changes);
      setOrder(updated);
    } catch (updateError) {
      setError(updateError.message);
    }
  };
  const verify = async () => {
    try {
      const updated = await onVerifyDelivery(order, otp);
      setOrder(updated);
      setOtp('');
    } catch (verifyError) {
      setError(verifyError.message);
    }
  };
  return <section className="admin-detail-page">
    <button className="admin-back-link" type="button" onClick={onBack}><ArrowRight className="back-arrow" size={15} /> Back to orders</button>
    <div className="admin-detail-heading"><div><span>ORDER DETAILS</span><h2>{order.code}</h2><p>Placed {formatAdminDate(order.createdAt)}</p></div><span className={`admin-status-chip status-${order.status}`}>{formatOrderStatus(order.status)}</span></div>
    <div className="admin-order-detail-grid">
      <section className="admin-detail-card admin-order-items-card"><h3>Items ordered <span>{order.items.length}</span></h3>
        {order.items.map((item, index) => <article className="admin-order-item" key={`${item.product}-${index}`}>
          <div><b>{item.name}</b><span>{item.quantity} × {formatPrice(item.unitPrice)}</span></div>
          <strong>{formatPrice(item.quantity * item.unitPrice)}</strong>
          {Object.keys(item.attributes || {}).length > 0 && <dl className="admin-order-attributes">{Object.entries(item.attributes).map(([key, value]) => <div key={key}><dt>{key.replace(/[_-]/g, ' ')}</dt><dd>{String(value)}</dd></div>)}</dl>}
        </article>)}
        <div className="admin-order-total"><span>Subtotal</span><strong>{formatPrice(order.subtotal ?? order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0))}</strong></div>
        <div className="admin-order-total"><span>Delivery charge</span><strong>{formatPrice(order.deliveryCharge || 0)}</strong></div>
        <div className="admin-order-total order-grand-total"><span>Total</span><strong>{formatPrice(order.total)}</strong></div>
      </section>
      <section className="admin-detail-card"><h3>Customer</h3><dl>
        <div><dt>Name</dt><dd>{order.user?.name || order.shippingAddress?.recipient || '—'}</dd></div>
        <div><dt>Email</dt><dd>{order.user?.email || '—'}</dd></div>
        <div><dt>Phone</dt><dd>{order.user?.phone || order.shippingAddress?.phone || '—'}</dd></div>
        <div><dt>Customer since</dt><dd>{order.user?.createdAt ? formatAdminDate(order.user.createdAt) : '—'}</dd></div>
      </dl><h3 className="admin-subheading">Delivery address</h3><p className="admin-address-copy">{order.shippingAddress?.recipient}<br />{order.shippingAddress?.phone}<br />{order.shippingAddress?.address}, {order.shippingAddress?.district}</p></section>
      <section className="admin-detail-card admin-order-controls"><h3>Status and payment</h3>
        {error && <p className="form-error" role="alert">{error}</p>}
        <label>Order status<select value={order.status} disabled={['delivered', 'cancelled'].includes(order.status)} onChange={(event) => update({ status: event.target.value })}>
          <option value="pending_payment" disabled>Payment pending</option><option value="processing">Processing</option><option value="shipped">Shipped</option><option value="out_for_delivery">Out for delivery</option><option value="cancelled">Cancelled</option><option value="delivered" disabled>Delivered (OTP)</option>
        </select></label>
        <label>Payment method<input value={paymentMethodLabel(order.paymentMethod)} readOnly /></label>
        <label>Payment status<select value={order.paymentStatus} onChange={(event) => update({ paymentStatus: event.target.value })}>
          <option value="pending">Pending</option><option value="paid">Verified paid</option><option value="failed">Failed</option><option value="refunded" disabled>Refunded</option>
        </select></label>
        {order.status === 'out_for_delivery' && <div className="admin-delivery-otp"><label>Delivery verification code<input inputMode="numeric" maxLength="6" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} /></label><button className="button button-dark" type="button" onClick={verify} disabled={otp.length !== 6}>Verify delivery</button></div>}
      </section>
    </div>
  </section>;
}

function formatAdminDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function formatOrderStatus(status) {
  return String(status || '').split('_').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

function CategorySchemaManager({ schemas, onSave, onDelete }) {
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
    <div className="category-schema-heading"><div><b>Category-specific product specifications</b><small>Define size, color, material, and technical attributes for each category.</small></div></div>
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
  const [sourcing, setSourcing] = useState({
    supplierLocation: product?.sourcing?.supplierLocation || '',
    supplierContact: product?.sourcing?.supplierContact || '',
    originalCost: String(product?.sourcing?.originalCost ?? 0),
    shippingCost: String(product?.sourcing?.shippingCost ?? 0),
    marketingCost: String(product?.sourcing?.marketingCost ?? 0),
  });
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
  const landedCost = Number(sourcing.originalCost || 0) + Number(sourcing.shippingCost || 0) + Number(sourcing.marketingCost || 0);
  const sourcingMargin = currentPrice > 0 ? Math.round(((currentPrice - landedCost) / currentPrice) * 10000) / 100 : 0;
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
      sourcing: {
        supplierLocation: sourcing.supplierLocation.trim(),
        supplierContact: sourcing.supplierContact.trim(),
        originalCost: Number(sourcing.originalCost || 0),
        shippingCost: Number(sourcing.shippingCost || 0),
        marketingCost: Number(sourcing.marketingCost || 0),
      },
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
    <fieldset className="admin-media-fieldset sourcing-fieldset">
      <legend>Private sourcing · Admin only</legend>
      <div className="admin-pricing-inputs">
        <label>Supplier location<input value={sourcing.supplierLocation} onChange={(event) => setSourcing((current) => ({ ...current, supplierLocation: event.target.value }))} maxLength={200} placeholder="City, district or country" /></label>
        <label>Supplier contact<input value={sourcing.supplierContact} onChange={(event) => setSourcing((current) => ({ ...current, supplierContact: event.target.value }))} maxLength={100} placeholder="Phone, email or representative" /></label>
        <label>Original cost (BDT)<input type="number" min="0" step="1" value={sourcing.originalCost} onChange={(event) => setSourcing((current) => ({ ...current, originalCost: event.target.value }))} /></label>
        <label>Shipping cost (BDT)<input type="number" min="0" step="1" value={sourcing.shippingCost} onChange={(event) => setSourcing((current) => ({ ...current, shippingCost: event.target.value }))} /></label>
        <label>Marketing cost (BDT)<input type="number" min="0" step="1" value={sourcing.marketingCost} onChange={(event) => setSourcing((current) => ({ ...current, marketingCost: event.target.value }))} /></label>
      </div>
      <div className="sourcing-preview"><span>Landed cost <b>{formatPrice(landedCost)}</b></span><span>Estimated margin <b>{sourcingMargin}%</b></span></div>
      <small className="admin-field-note">Landed cost and margin are recalculated by the server and are never included in public product responses.</small>
    </fieldset>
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
  token, slides: storefrontSlides, onSaved, onNotify, onUploadImage, categories,
}) {
  const [slides, setSlides] = useState(storefrontSlides);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest('/admin/carousel', { token })
      .then(({ slides: result }) => { if (active) setSlides(carouselSlidesFromApi(result)); })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message);
          onNotify(requestError.message);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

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
        token,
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
        <div className="eyebrow"><span /> STORE CONTENT</div>
        <h2 id="carousel-manager-title">Homepage carousel</h2>
        <p>Manage promotional slides and the actions shown to shoppers.</p>
      </div>
    </div>
    {loading ? <div className="carousel-manager-loading"><span className="loading-dot" /> Loading saved slides…</div> : <form className="carousel-manager-form" onSubmit={saveSlides}>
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
  </section>;
}

function HomeCategoryManager({ token, onNotify, onUploadImage, onSaved }) {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCategory, setUploadingCategory] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest('/admin/home-categories', { token })
      .then(({ categories: result }) => { if (active) setCategories(result); })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message);
          onNotify(requestError.message);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  const updateCategory = (categoryName, changes) => setCategories((current) => current.map((item) => (
    item.category === categoryName ? { ...item, ...changes } : item
  )));
  const moveCategory = (index, direction) => setCategories((current) => {
    const destination = index + direction;
    if (destination < 0 || destination >= current.length) return current;
    const next = [...current];
    [next[index], next[destination]] = [next[destination], next[index]];
    return next.map((item, order) => ({ ...item, order }));
  });
  const uploadCategoryImage = async (category, file, input) => {
    if (!file) return;
    setUploadingCategory(category);
    setError('');
    try {
      const { url } = await onUploadImage(file);
      updateCategory(category, { image: url });
      onNotify(`${category} image uploaded.`);
    } catch (uploadError) {
      setError(uploadError.message);
      onNotify(uploadError.message);
    } finally {
      setUploadingCategory('');
      input.value = '';
    }
  };
  const saveCategories = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { categories: saved } = await apiRequest('/admin/home-categories', {
        method: 'PUT',
        token,
        body: JSON.stringify({
          categories: categories.map((item, order) => ({ ...item, order })),
        }),
      });
      setCategories(saved);
      onSaved(saved);
      onNotify('Homepage categories saved.');
    } catch (saveError) {
      setError(saveError.message);
      onNotify(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="carousel-manager-loading"><span className="loading-dot" /> Loading category settings…</div>;
  return <form className="carousel-manager-form" onSubmit={saveCategories}>
    <div className="carousel-manager-summary">
      <div><b>{categories.length}</b><span>categories · <b>{categories.filter((item) => item.visible).length}</b> visible on storefront</span></div>
    </div>
    {!categories.length && <p className="home-section-empty">Create a product category first to manage it here.</p>}
    {categories.map((item, index) => <article className={`carousel-editor-card home-category-editor ${item.visible ? '' : 'is-inactive'}`} key={item.category}>
      <div className="carousel-editor-card-heading">
        <div><span className="carousel-slide-number">{String(index + 1).padStart(2, '0')}</span><div><h2>{item.title}</h2><small>{item.visible ? 'Shown on storefront' : 'Hidden from storefront'}</small></div></div>
        <div className="carousel-editor-order">
          <button type="button" className="icon-button" aria-label={`Move ${item.category} up`} disabled={index === 0} onClick={() => moveCategory(index, -1)}><ChevronUp size={17} /></button>
          <button type="button" className="icon-button" aria-label={`Move ${item.category} down`} disabled={index === categories.length - 1} onClick={() => moveCategory(index, 1)}><ChevronDown size={17} /></button>
        </div>
      </div>
      <div className="home-category-editor-layout">
        <div className="carousel-editor-fields">
          <label>Category<input value={item.category} readOnly /></label>
          <label>Display title<input value={item.title} maxLength={120} required onChange={(event) => updateCategory(item.category, { title: event.target.value })} /></label>
          <label>Background image URL<input type="url" value={item.image} onChange={(event) => updateCategory(item.category, { image: event.target.value })} placeholder="https://…/category.webp" /></label>
          <label className="product-visible-toggle"><input type="checkbox" checked={item.visible} onChange={(event) => updateCategory(item.category, { visible: event.target.checked })} /> Show this category on the storefront</label>
          <label className="admin-file-input carousel-image-upload"><Upload size={15} /> {uploadingCategory === item.category ? 'Uploading image…' : 'Upload background to Cloudinary'}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploadingCategory === item.category} onChange={(event) => uploadCategoryImage(item.category, event.target.files?.[0], event.currentTarget)} />
          </label>
        </div>
        <div className="carousel-editor-preview-wrap">
          <span className="carousel-preview-label">CATEGORY PREVIEW</span>
          <div className="home-category-admin-preview">
            {item.image && <img src={item.image} alt="" />}
            <span>{item.title || item.category}</span>
          </div>
        </div>
      </div>
    </article>)}
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="carousel-manager-savebar">
      <span><ShieldCheck size={15} /> Images, titles, visibility and order control the storefront carousel.</span>
      <button className="button button-dark" type="submit" disabled={saving || Boolean(uploadingCategory)}>{saving ? 'Saving categories…' : 'Save categories'} <Check size={15} /></button>
    </div>
  </form>;
}

function Metric({ label, value, change, icon: Icon }) {
  return <div className="metric-card"><div className="metric-head"><span>{label}</span><i><Icon size={16} /></i></div><strong>{value}</strong><div className="metric-foot"><span><Icon size={13} /> {change}</span></div></div>;
}

function ProductGrowth({ product, onClose }) {
  const interestHistory = product.interestHistory || salesData.map((item, index) => ({
    day: item.day,
    interest: Math.round(100 * (0.72 + index * 0.045)),
  }));
  return <section className="product-growth"><div className="chart-heading"><div><span>PRODUCT-LEVEL GROWTH</span><h3>{product.name}</h3></div><button onClick={onClose}>Close <X size={13} /></button></div><div className="growth-metrics"><div><small>UNITS SOLD</small><b>{product.sold}</b></div><div><small>CUSTOMER INTEREST</small><b className="growth-interest">{product.interest} <ArrowUpRight size={14} /></b></div><div><small>INVENTORY STATUS</small><b className={product.stock < 15 ? 'stock-low' : ''}>{product.stock} <span>in stock</span></b></div></div><div className="growth-chart-heading">CUSTOMER INTEREST TREND · LAST 7 DAYS</div><div className="growth-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={interestHistory} margin={{ top: 7, right: 6, left: -26, bottom: 0 }}><defs><linearGradient id="interestFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#64896d" stopOpacity={0.16} /><stop offset="95%" stopColor="#64896d" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#e9ede8" strokeDasharray="3 5" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#9aa39a', fontSize: 10 }} /><Tooltip formatter={(value) => [`${value}%`, 'Interest index']} /><Area type="monotone" dataKey="interest" stroke="#64896d" strokeWidth={2} fill="url(#interestFill)" /></AreaChart></ResponsiveContainer></div></section>;
}

function CartDrawer({ cart, subtotal, settings, loading, error, onClose, onQuantity, onCheckout }) {
  const deliveryCharge = settings?.deliveryCharge || 0;
  const canCheckout = !loading && !error && settings?.paymentMethods?.length > 0;
  return <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <motion.aside className="cart-drawer" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 28, stiffness: 280 }}>
      <div className="drawer-heading"><div><span className="eyebrow"><span /> YOUR GOOD THINGS</span><h2>Your bag <small>({cart.reduce((sum, item) => sum + item.quantity, 0)})</small></h2></div><button className="icon-button" onClick={onClose} aria-label="Close bag"><X size={20} /></button></div>
      {cart.length ? <>
        <div className="cart-items">{cart.map((item) => <div className="cart-item" key={item.id}><img src={item.image} alt={item.name} /><div className="cart-item-copy"><small>{item.category}</small><b>{item.name}</b><strong>{formatPrice(item.price)}</strong><div className="quantity-control"><button onClick={() => onQuantity(item.id, -1)} aria-label="Decrease quantity"><Minus size={12} /></button><span>{item.quantity}</span><button onClick={() => onQuantity(item.id, 1)} aria-label="Increase quantity"><Plus size={12} /></button></div></div></div>)}</div>
        <div className="checkout-area">
          <div className="delivery-progress"><Truck size={16} /><span><b>{loading ? 'ডেলিভারি চার্জ লোড হচ্ছে' : settings ? deliveryCharge ? 'ডেলিভারি চার্জ প্রযোজ্য' : 'বাংলাদেশজুড়ে বিনামূল্যে ডেলিভারি' : 'ডেলিভারি চার্জ পাওয়া যায়নি'}</b></span></div>
          <div className="checkout-summary-row"><span>পণ্যের উপমোট</span><b>{formatPrice(subtotal)}</b></div>
          {settings && <div className="checkout-summary-row"><span>ডেলিভারি চার্জ</span><b>{formatPrice(deliveryCharge)}</b></div>}
          {settings && <div className="checkout-summary-row checkout-summary-total"><span>সর্বমোট</span><b>{formatPrice(subtotal + deliveryCharge)}</b></div>}
          {error && <p className="checkout-inline-error" role="alert">ডেলিভারি ও পেমেন্টের তথ্য লোড করা যায়নি। পরে আবার চেষ্টা করুন।</p>}
          <button className="button button-dark checkout-button" onClick={onCheckout} disabled={!canCheckout}>{loading ? 'তথ্য লোড হচ্ছে…' : 'চেকআউট চালিয়ে যান'} <ArrowRight size={16} /></button>
          {settings?.paymentMethods?.length > 0 && <div className="payment-methods"><span>পেমেন্ট পদ্ধতি</span><b>{settings.paymentMethods.map((method) => method === 'cod' ? 'ক্যাশ অন ডেলিভারি' : 'bKash').join(' · ')}</b></div>}
        </div>
      </> : <div className="cart-empty"><span><ShoppingBag size={24} /></span><h3>Your bag is taking a little nap.</h3><p>Let’s find something worth waking up for.</p><button className="button button-dark" onClick={onClose}>Go find good things <ArrowRight size={14} /></button></div>}
    </motion.aside>
  </motion.div>;
}

function ProductDetailsPage({ product, products, checkoutSettings, token, onNotify, onClose, onAdd, isLoved, onLove, onOpen }) {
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
        <div className="pdp-delivery-card"><div><Truck size={18} /><span><b>Delivery across Bangladesh</b><small>{checkoutSettings ? checkoutSettings.deliveryCharge ? `Delivery charge: ${formatPrice(checkoutSettings.deliveryCharge)} — confirmed in your order summary.` : 'Free delivery; the final total is confirmed in your order summary.' : 'Delivery charge is shown in the order summary.'}</small></span></div><div><MapPin size={17} /><span><b>Estimated delivery</b><small>Address and delivery timing confirmed during checkout.</small></span></div></div>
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
  about: { title: 'About Bazar Max', intro: 'Bazar Max is built to make everyday online shopping in Bangladesh feel clear, convenient, and dependable. We focus on useful product information, transparent checkout, and reliable order updates.', points: ['Shop everyday essentials with clear prices before checkout.', 'Orders are delivered across Bangladesh, with updates to help you follow their progress.', 'Delivery is confirmed with a one-time code, helping protect customers and delivery partners.'] },
  shipping: { title: 'Delivery details', intro: 'We deliver orders across Bangladesh. Delivery charges and the estimated delivery window are shown during checkout before you place an order.', points: ['Your order confirmation includes the items and total submitted.', 'Cash on delivery is available where shown at checkout.', 'A one-time code is used to confirm delivery.'] },
  returns: { title: 'Returns and support', intro: 'If an item arrives damaged or does not match your order, contact our support team promptly with your order details.', points: ['Return requests should be submitted within seven days of delivery.', 'Keep the item and its packaging until your request is reviewed.', 'Approved refunds are handled through the original order support process.'] },
  privacy: { title: 'Privacy policy', intro: 'BazarMax uses account and order details to operate the storefront, fulfil orders, and protect account access.', points: ['Contact details are used for account verification and order communication.', 'Verification codes are time-limited and are not displayed in your account.', 'You can update profile information from Account settings.'] },
  terms: { title: 'Terms and conditions', intro: 'By placing an order, you confirm that the order and delivery details are accurate and that you are authorized to use the account.', points: ['Product availability and prices are confirmed when an order is submitted.', 'Please provide a reachable phone number and complete delivery address.', 'Account access and verification codes should be kept private.'] },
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

function StoreFooter({ onSelectNav, onNavigatePolicy, checkoutSettings }) {
  return <footer className="store-footer">
    <div className="store-footer-main">
      <div className="store-footer-brand"><button className="brand" onClick={() => onSelectNav('shop')} aria-label="BazarMax home"><BrandLogo /></button><p>Everyday essentials and thoughtful finds, delivered across Bangladesh.</p><div className="footer-trust-badges"><span><ShieldCheck size={15} /> Secure account</span><span><Truck size={15} /> Nationwide delivery</span><span><BadgeCheck size={15} /> Verified delivery</span></div></div>
      <div className="store-footer-column"><h3>Customer service</h3><button onClick={() => onSelectNav('orders')}>Track an order</button><button onClick={() => onSelectNav('account')}>Account settings</button><button onClick={() => onNavigatePolicy('returns')}>Returns and support</button><button onClick={() => onNavigatePolicy('customer-service')}>Contact and help</button></div>
      <div className="store-footer-column"><h3>Policies</h3><button onClick={() => onNavigatePolicy('shipping')}>Delivery information</button><button onClick={() => onNavigatePolicy('returns')}>Returns policy</button><button onClick={() => onNavigatePolicy('privacy')}>Privacy policy</button><button onClick={() => onNavigatePolicy('terms')}>Terms and conditions</button></div>
    </div>
    <div className="store-footer-bottom"><span>© {new Date().getFullYear()} BazarMax</span><span>Clear pricing · {checkoutSettings ? checkoutSettings.paymentMethods.includes('cod') ? 'Cash on delivery' : 'Secure online payment' : 'Payment options shown at checkout'} · Support for every order</span></div>
  </footer>;
}

function CompareModal({ items, onClose, onRemove }) {
  return <motion.div className="overlay modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}><motion.div className="compare-modal" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}><div className="compare-heading"><div><div className="eyebrow"><span /> A CLOSER LOOK</div><h2>Find the one that <em>feels right.</em></h2></div><button className="icon-button" onClick={onClose} aria-label="Close comparison"><X size={19} /></button></div>{items.length ? <div className="compare-table"><div className="compare-attribute">The good stuff</div>{items.map((product) => <div className="compare-product" key={product.id}><button className="compare-remove" onClick={() => onRemove(product.id)} aria-label={`Remove ${product.name}`}><X size={13} /></button><img src={product.image} alt={product.name} /><b>{product.name}</b></div>)}<div className="compare-attribute">Price</div>{items.map((product) => <strong key={product.id}>{formatPrice(product.price)}</strong>)}<div className="compare-attribute">Category</div>{items.map((product) => <span key={product.id}>{product.category}</span>)}<div className="compare-attribute">Customer rating</div>{items.map((product) => <span className="compare-rating" key={product.id}><Star size={12} fill="currentColor" /> {product.rating} ({product.reviews})</span>)}<div className="compare-attribute">Availability</div>{items.map((product) => <span key={product.id}>{product.stock < 15 ? `Only ${product.stock} left` : 'In stock'}</span>)}</div> : <p className="compare-empty">Add at least one product to compare.</p>}</motion.div></motion.div>;
}

export default App;
