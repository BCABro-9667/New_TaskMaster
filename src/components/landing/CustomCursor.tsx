'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const INTERACTIVE_SELECTOR =
  'a, button, [role="button"], [role="tab"], [role="link"], input, textarea, select, label[for], summary, [tabindex]:not([tabindex="-1"]), [data-interactive="true"]';

export function CustomCursor() {
  const cursorWrapperRef = useRef<HTMLDivElement>(null);
  const [isPointer, setIsPointer] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);

  useEffect(() => {
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reducedMotion) {
      setIsEnabled(false);
      return;
    }

    setIsEnabled(true);

    const mousePos = { x: -100, y: -100 };
    const cursorPos = { x: -100, y: -100 };
    const speed = 0.22;

    let animationFrameId: number;

    const animate = () => {
      cursorPos.x += (mousePos.x - cursorPos.x) * speed;
      cursorPos.y += (mousePos.y - cursorPos.y) * speed;

      if (cursorWrapperRef.current) {
        cursorWrapperRef.current.style.transform = `translate3d(${cursorPos.x}px, ${cursorPos.y}px, 0)`;
      }

      animationFrameId = requestAnimationFrame(animate);
    };

    const handleMouseMove = (e: MouseEvent) => {
      mousePos.x = e.clientX;
      mousePos.y = e.clientY;
      setIsVisible(true);

      const target = e.target instanceof Element ? e.target : null;
      const interactiveEl = target?.closest(INTERACTIVE_SELECTOR);
      setIsPointer(Boolean(interactiveEl));
    };

    const handleMouseDown = () => setIsPressed(true);
    const handleMouseUp = () => setIsPressed(false);
    const handleMouseLeave = () => setIsVisible(false);

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('mouseleave', handleMouseLeave);
    animationFrameId = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseleave', handleMouseLeave);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  if (!isEnabled) {
    return null;
  }

  return (
    <div
      ref={cursorWrapperRef}
      aria-hidden="true"
      className={cn(
        'fixed top-0 left-0 z-[9999] pointer-events-none transition-opacity duration-150',
        isVisible ? 'opacity-100' : 'opacity-0'
      )}
    >
      {/* Outer interactive halo ring */}
      <div
        className={cn(
          'h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-[transform,background-color,border-color,opacity] duration-200 ease-out will-change-transform',
          isPointer
            ? 'border-primary bg-primary/20 backdrop-blur-[1px] scale-[1.85]'
            : 'border-primary/80 bg-primary/10 scale-100',
          isPressed && (isPointer ? 'scale-[1.45]' : 'scale-[0.82]')
        )}
      />
      {/* Crisp center dot */}
      <div
        className={cn(
          'absolute top-0 left-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary transition-transform duration-150 ease-out',
          isPointer ? 'scale-125' : 'scale-100',
          isPressed && 'scale-75'
        )}
      />
    </div>
  );
}
