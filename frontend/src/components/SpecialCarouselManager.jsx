import { useEffect, useState } from 'react';
import { Check, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import { formatPrice } from '../data';
import { apiRequest, productDiscountPercent, productFromApi } from '../api';

const DEFAULT_SETTINGS = {
  enabled: true,
  title: 'Special for You',
  itemCount: 10,
  slideDelay: 2000,
  animationSpeed: 450,
};

function normalizeItems(items = []) {
  return items.map((item) => ({
    product: productFromApi(item.product),
    image: item.image || '',
  }));
}

export default function SpecialCarouselManager({ token, onNotify, onUploadImage, onSaved }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [items, setItems] = useState([]);
  const [discountDrafts, setDiscountDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingItemId, setSavingItemId] = useState('');
  const [uploadingItemId, setUploadingItemId] = useState('');
  const [error, setError] = useState('');

  const loadSettings = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest('/admin/special-carousel', { token });
      setSettings(result.settings);
      setItems(normalizeItems(result.items));
      setDiscountDrafts(Object.fromEntries(result.items.map((item) => [
        String(item.product._id || item.product.id),
        String(productFromApi(item.product).discountPercent || 0),
      ])));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    apiRequest('/admin/special-carousel', { token })
      .then((result) => {
        if (!active) return;
        setSettings(result.settings);
        setItems(normalizeItems(result.items));
        setDiscountDrafts(Object.fromEntries(result.items.map((item) => [
          String(item.product._id || item.product.id),
          String(productFromApi(item.product).discountPercent || 0),
        ])));
        setError('');
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  const saveSettings = async (event) => {
    event.preventDefault();
    setSavingSettings(true);
    setError('');
    try {
      const result = await apiRequest('/admin/special-carousel', {
        method: 'PUT',
        token,
        body: JSON.stringify(settings),
      });
      setSettings(result.settings);
      onSaved();
      onNotify('Special for You settings saved.');
    } catch (requestError) {
      setError(requestError.message);
      onNotify(requestError.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const replaceItem = (nextItem) => {
    const product = productFromApi(nextItem.product);
    const id = String(product.id);
    setItems((current) => current.map((item) => String(item.product.id) === id
      ? { product, image: nextItem.image || '' }
      : item));
    setDiscountDrafts((current) => ({ ...current, [id]: String(product.discountPercent || 0) }));
  };

  const saveDiscount = async (item) => {
    const id = String(item.product.id);
    const discountPercent = Number(discountDrafts[id]);
    if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 99) {
      setError('Discount must be a whole number between 0 and 99.');
      return;
    }
    setSavingItemId(id);
    setError('');
    try {
      const result = await apiRequest(`/admin/special-carousel/items/${encodeURIComponent(id)}`, {
        method: 'PUT',
        token,
        body: JSON.stringify({ discountPercent }),
      });
      replaceItem(result.item);
      onSaved(result.item.product);
      onNotify(`${item.product.name} price updated across the store.`);
    } catch (requestError) {
      setError(requestError.message);
      onNotify(requestError.message);
    } finally {
      setSavingItemId('');
    }
  };

  const saveImage = async (item, file, input) => {
    if (!file) return;
    const id = String(item.product.id);
    setUploadingItemId(id);
    setError('');
    try {
      const { url } = await onUploadImage(file);
      const result = await apiRequest(`/admin/special-carousel/items/${encodeURIComponent(id)}`, {
        method: 'PUT',
        token,
        body: JSON.stringify({ image: url }),
      });
      replaceItem(result.item);
      onSaved(result.item.product);
      onNotify(`${item.product.name} carousel image updated.`);
    } catch (requestError) {
      setError(requestError.message);
      onNotify(requestError.message);
    } finally {
      setUploadingItemId('');
      input.value = '';
    }
  };

  const removeItem = async (item) => {
    if (!window.confirm(`Remove ${item.product.name} from Special for You? Its current product price will remain unchanged.`)) return;
    const id = String(item.product.id);
    setError('');
    try {
      const result = await apiRequest(`/admin/special-carousel/items/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        token,
      });
      setItems(normalizeItems(result.items));
      setDiscountDrafts((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      onSaved();
      onNotify(`${item.product.name} removed from the carousel. Product pricing was not changed.`);
    } catch (requestError) {
      setError(requestError.message);
      onNotify(requestError.message);
    }
  };

  if (loading) return <div className="data-state" role="status"><span className="loading-spinner" /> Loading Special for You settings…</div>;
  return <section className="special-carousel-manager">
    <div className="admin-section-intro">
      <h2>Special for You carousel</h2>
      <p>Choose products, set global product discounts, and tune the mobile-first slider.</p>
    </div>
    {error && <div className="data-state data-state-error" role="alert">
      <span>{error}</span>
      <button className="button button-outline" type="button" onClick={loadSettings}>Reload settings</button>
    </div>}
    <form className="special-carousel-settings" onSubmit={saveSettings}>
      <label className="checkout-setting-row">
        <span><b>Show carousel</b><small>Hide it from the storefront without removing its products.</small></span>
        <input type="checkbox" checked={settings.enabled} onChange={(event) => setSettings((current) => ({ ...current, enabled: event.target.checked }))} />
      </label>
      <label className="special-carousel-setting-field">
        <span>Carousel heading</span>
        <input value={settings.title} maxLength={60} required onChange={(event) => setSettings((current) => ({ ...current, title: event.target.value }))} />
      </label>
      <label className="special-carousel-setting-field">
        <span>Products to show (2–25)</span>
        <input type="number" min="2" max="25" step="1" value={settings.itemCount} onChange={(event) => setSettings((current) => ({ ...current, itemCount: Number(event.target.value) }))} />
      </label>
      <label className="special-carousel-setting-field">
        <span>Pause per card (milliseconds)</span>
        <input type="number" min="1000" max="15000" step="100" value={settings.slideDelay} onChange={(event) => setSettings((current) => ({ ...current, slideDelay: Number(event.target.value) }))} />
      </label>
      <label className="special-carousel-setting-field">
        <span>Slide animation (milliseconds)</span>
        <input type="number" min="150" max="2000" step="50" value={settings.animationSpeed} onChange={(event) => setSettings((current) => ({ ...current, animationSpeed: Number(event.target.value) }))} />
      </label>
      <button className="button button-dark" type="submit" disabled={savingSettings}>
        {savingSettings ? 'Saving carousel…' : 'Save carousel settings'} <Check size={15} />
      </button>
    </form>

    <div className="special-carousel-items-heading">
      <div><h3>Carousel products</h3><span>{items.length} / 25 selected · Add products from the Products section.</span></div>
      <Sparkles size={18} />
    </div>
    <p className="special-carousel-pricing-note">Discount changes update the product’s real price everywhere. Removing an item does not undo its price update.</p>
    <div className="special-carousel-admin-items">
      {items.map((item) => {
        const id = String(item.product.id);
        const image = item.image || item.product.image;
        const currentDiscount = productDiscountPercent(item.product);
        return <article className="special-carousel-admin-item" key={id}>
          <img className="special-carousel-admin-image" src={image} alt="" />
          <div className="special-carousel-admin-details">
            <h4>{item.product.name}</h4>
            <span>{formatPrice(item.product.price)}{item.product.originalPrice > item.product.price ? ` · was ${formatPrice(item.product.originalPrice)}` : ''}</span>
            <small>{item.product.category}</small>
          </div>
          <label className="special-carousel-discount-control">
            <span>Discount %</span>
            <input
              type="number"
              min="0"
              max="99"
              step="1"
              value={discountDrafts[id] ?? String(currentDiscount)}
              onChange={(event) => setDiscountDrafts((current) => ({ ...current, [id]: event.target.value }))}
            />
          </label>
          <div className="special-carousel-item-actions">
            <button className="button button-outline" type="button" disabled={savingItemId === id} onClick={() => saveDiscount(item)}>
              {savingItemId === id ? 'Saving…' : 'Save price'}
            </button>
            <label className="special-carousel-image-upload" title="Upload a carousel image">
              <ImagePlus size={15} /> {uploadingItemId === id ? 'Uploading…' : 'Image'}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploadingItemId === id} onChange={(event) => saveImage(item, event.currentTarget.files?.[0], event.currentTarget)} />
            </label>
            <button className="icon-button" type="button" aria-label={`Remove ${item.product.name} from carousel`} onClick={() => removeItem(item)}>
              <Trash2 size={15} />
            </button>
          </div>
        </article>;
      })}
      {!items.length && <p className="empty-search">Add products from Admin → Products to start the carousel.</p>}
    </div>
  </section>;
}
