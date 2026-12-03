import { Children, cloneElement, forwardRef, isValidElement, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import gsap from 'gsap';

export const Card = forwardRef(function Card({ customClass = '', className = '', ...props }, ref) {
  return <div ref={ref} {...props} className={`card-swap-card ${customClass} ${className}`.trim()} />;
});

export default function CardSwap({
  width = '100%',
  height = 220,
  cardDistance = 22,
  verticalDistance = 14,
  delay = 5000,
  pauseOnHover = true,
  skewAmount = 3,
  easing = 'elastic',
  onCardClick,
  children,
}) {
  const cards = Children.toArray(children).filter(isValidElement);
  const cardRefs = useRef([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener('change', updatePreference);
    return () => preference.removeEventListener('change', updatePreference);
  }, []);

  useEffect(() => {
    if (!cards.length) return undefined;
    cards.forEach((_, index) => {
      const card = cardRefs.current[index];
      if (!card) return;
      const position = (index - activeIndex + cards.length) % cards.length;
      gsap.to(card, {
        x: position * cardDistance,
        y: position * verticalDistance,
        z: position * -24,
        rotationY: position * -skewAmount,
        scale: 1 - position * 0.035,
        autoAlpha: Math.max(0.35, 1 - position * 0.15),
        zIndex: cards.length - position,
        duration: reducedMotion ? 0 : 0.72,
        ease: easing === 'elastic' && !reducedMotion ? 'elastic.out(1, 0.72)' : 'power2.inOut',
        overwrite: 'auto',
      });
    });
    return () => cardRefs.current.forEach(card => card && gsap.killTweensOf(card));
  }, [activeIndex, cardDistance, cards.length, easing, reducedMotion, skewAmount, verticalDistance]);

  useEffect(() => {
    if (cards.length < 2 || paused || reducedMotion) return undefined;
    const timer = window.setTimeout(
      () => setActiveIndex(index => (index + 1) % cards.length),
      Math.max(1500, delay),
    );
    return () => window.clearTimeout(timer);
  }, [activeIndex, cards.length, delay, paused, reducedMotion]);

  function moveCard(direction) {
    if (cards.length < 2) return;
    setActiveIndex(index => (index + direction + cards.length) % cards.length);
  }

  function handleCardKeyDown(event, index) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    setActiveIndex(index);
    onCardClick?.(index);
  }

  const cardWidth = `calc(100% - ${cardDistance * Math.max(0, cards.length - 1)}px)`;

  return (
    <div
      className="card-swap"
      style={{ width: typeof width === 'number' ? `${width}px` : width, maxWidth: '100%' }}
      onMouseEnter={() => pauseOnHover && setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div className="card-swap-stage" style={{ height: typeof height === 'number' ? `${height}px` : height }}>
        {cards.map((child, index) => {
          const originalClick = child.props.onClick;
          const position = (index - activeIndex + cards.length) % cards.length;
          return cloneElement(child, {
            key: child.key ?? index,
            ref: node => { cardRefs.current[index] = node; },
            className: child.props.className || '',
            style: { ...child.props.style, width: cardWidth, height: '100%' },
            'aria-hidden': position !== 0,
            tabIndex: position === 0 ? 0 : -1,
            onClick: event => {
              originalClick?.(event);
              onCardClick?.(index);
              setActiveIndex(index);
            },
            onKeyDown: event => handleCardKeyDown(event, index),
          });
        })}
      </div>
      {cards.length > 1 && (
        <div className="card-swap-controls">
          <button type="button" aria-label="Previous insight" onClick={() => moveCard(-1)}>
            <ChevronLeft size={16}/>
          </button>
          <span>{activeIndex + 1} / {cards.length}</span>
          <button type="button" aria-label="Next insight" onClick={() => moveCard(1)}>
            <ChevronRight size={16}/>
          </button>
        </div>
      )}
    </div>
  );
}
