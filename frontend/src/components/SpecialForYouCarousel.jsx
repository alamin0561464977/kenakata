import { useCallback, useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { formatPrice } from '../data';
import { productDiscountPercent } from '../api';

export default function SpecialForYouCarousel({
  products,
  title,
  itemCount,
  slideDelay,
  animationSpeed,
  loading,
  canEdit,
  onEdit,
  onOpen,
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const containerRef = useRef(null);
  const cardRefs = useRef([]);
  const animationRef = useRef(0);
  const scrollFrameRef = useRef(0);
  const activeIndexRef = useRef(0);
  const visibleProducts = products.slice(0, itemCount);

  const centerCard = useCallback((index, duration = animationSpeed) => {
    const container = containerRef.current;
    const card = cardRefs.current[index];
    if (!container || !card) return;
    const target = Math.max(0, card.offsetLeft - (container.clientWidth - card.clientWidth) / 2);
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    if (duration <= 0) {
      container.scrollLeft = target;
      return;
    }

    const start = container.scrollLeft;
    const distance = target - start;
    const startedAt = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - ((1 - progress) ** 3);
      container.scrollLeft = start + distance * eased;
      if (progress < 1) animationRef.current = requestAnimationFrame(step);
    };
    animationRef.current = requestAnimationFrame(step);
  }, [animationSpeed]);

  useEffect(() => {
    activeIndexRef.current = 0;
    setActiveIndex(0);
    centerCard(0, 0);
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [centerCard, visibleProducts.length]);

  useEffect(() => {
    if (paused || visibleProducts.length < 2) return undefined;
    const timer = window.setInterval(() => {
      const next = (activeIndexRef.current + 1) % visibleProducts.length;
      activeIndexRef.current = next;
      setActiveIndex(next);
      centerCard(next);
    }, slideDelay + animationSpeed);
    return () => window.clearInterval(timer);
  }, [animationSpeed, centerCard, paused, slideDelay, visibleProducts.length]);

  useEffect(() => () => {
    if (scrollFrameRef.current) cancelAnimationFrame(scrollFrameRef.current);
  }, []);

  const syncActiveCard = () => {
    if (scrollFrameRef.current) return;
    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = 0;
      const container = containerRef.current;
      if (!container) return;
      const center = container.getBoundingClientRect().left + container.clientWidth / 2;
      let nearestIndex = 0;
      let nearestDistance = Infinity;
      cardRefs.current.slice(0, visibleProducts.length).forEach((card, index) => {
        if (!card) return;
        const bounds = card.getBoundingClientRect();
        const distance = Math.abs(bounds.left + bounds.width / 2 - center);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = index;
        }
      });
      activeIndexRef.current = nearestIndex;
      setActiveIndex(nearestIndex);
    });
  };

  return <section className="special-carousel" aria-label={title} style={{ '--special-carousel-speed': `${animationSpeed}ms` }}>
    <header className="special-carousel-heading">
      <h2>{title}</h2>
      {canEdit && <button className="special-carousel-edit" type="button" onClick={onEdit} aria-label="Edit Special for You carousel" title="Edit carousel">
        <Pencil size={15} />
      </button>}
    </header>
    {visibleProducts.length ? <div
      className="special-carousel-track"
      ref={containerRef}
      onScroll={syncActiveCard}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      {visibleProducts.map((product, index) => {
        const discount = productDiscountPercent(product);
        const originalPrice = Number(product.originalPrice);
        return <button
          key={product.id}
          className={`special-carousel-card ${index === activeIndex ? 'is-active' : ''}`}
          type="button"
          ref={(element) => { cardRefs.current[index] = element; }}
          onClick={() => onOpen(product)}
          aria-label={`${product.name}, ${formatPrice(product.price)}${discount ? `, ${discount}% off` : ''}`}
        >
          <img src={product.image} alt="" loading="lazy" />
          <span className="special-carousel-pricing">
            <b>{formatPrice(product.price)}</b>
            {discount > 0 && <span className="special-carousel-discount">{discount}% off</span>}
            {discount > 0 && originalPrice > product.price && <del>{formatPrice(originalPrice)}</del>}
          </span>
        </button>;
      })}
    </div> : <div className="special-carousel-empty" role="status">
      {loading ? 'Finding your next favorite…' : 'New finds are on their way.'}
    </div>}
  </section>;
}
