import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { useMemo, useRef, useState } from 'react';

const DEFAULT_SPRING = { mass: 0.1, stiffness: 150, damping: 12 };

function DockItem({ item, mouseX, spring, distance, baseItemSize, magnification, reduceMotion }) {
  const ref = useRef(null);
  const [isFocused, setIsFocused] = useState(false);
  const itemDistance = useTransform(mouseX, value => {
    const rect = ref.current?.getBoundingClientRect();
    return rect ? Math.abs(value - (rect.left + rect.width / 2)) : distance;
  });
  const targetSize = useTransform(itemDistance, [0, distance], [magnification, baseItemSize]);
  const size = useSpring(targetSize, spring);
  const renderedSize = reduceMotion ? baseItemSize : size;

  function focusItem() {
    setIsFocused(true);
    const rect = ref.current?.getBoundingClientRect();
    if (rect) mouseX.set(rect.left + rect.width / 2);
  }

  return (
    <motion.button
      ref={ref}
      type="button"
      style={{ width: renderedSize, height: renderedSize }}
      className={`magnification-dock-item ${item.className || ''}`}
      onClick={item.onClick}
      onHoverStart={() => setIsFocused(true)}
      onHoverEnd={() => setIsFocused(false)}
      onFocus={focusItem}
      onBlur={() => setIsFocused(false)}
      aria-label={typeof item.label === 'string' ? item.label : 'Navigate'}
      aria-current={item.active ? 'page' : undefined}
    >
      <span className="magnification-dock-icon" aria-hidden="true">{item.icon}</span>
      <AnimatePresence>
        {isFocused && (
          <motion.span
            className="magnification-dock-tooltip"
            role="tooltip"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            {item.label}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export default function MagnificationDock({
  items,
  className = '',
  distance = 200,
  panelHeight = 64,
  baseItemSize = 50,
  magnification = 70,
  dockHeight = 88,
  spring = DEFAULT_SPRING,
}) {
  const mouseX = useMotionValue(-10000);
  const isHovered = useMotionValue(0);
  const reduceMotion = useReducedMotion();
  const maxHeight = useMemo(
    () => Math.max(dockHeight, magnification + magnification / 2 + 4),
    [dockHeight, magnification],
  );
  const heightTarget = useTransform(isHovered, [0, 1], [panelHeight, maxHeight]);
  const height = useSpring(heightTarget, spring);

  return (
    <motion.div
      className={`magnification-dock-container ${className}`}
      style={{ height: reduceMotion ? panelHeight : height }}
    >
      <motion.nav
        className="magnification-dock"
        onMouseMove={event => {
          isHovered.set(1);
          mouseX.set(event.clientX);
        }}
        onMouseLeave={() => {
          isHovered.set(0);
          mouseX.set(-10000);
        }}
        aria-label="Quick navigation"
      >
        {items.map((item, index) => (
          <DockItem
            key={item.id || item.label || index}
            item={item}
            mouseX={mouseX}
            spring={spring}
            distance={distance}
            baseItemSize={baseItemSize}
            magnification={magnification}
            reduceMotion={reduceMotion}
          />
        ))}
      </motion.nav>
    </motion.div>
  );
}
