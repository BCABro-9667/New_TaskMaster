'use client';

import * as React from 'react';
import type { NoteCategory } from '@/types';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';

interface NoteCategoryTabsProps {
  categories: NoteCategory[];
  activeCategoryId: string;
  onCategoryChange: (id: string) => void;
  onAddCategory?: () => void;
}

export function NoteCategoryTabs({
  categories,
  activeCategoryId,
  onCategoryChange,
  onAddCategory,
}: NoteCategoryTabsProps) {
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const isDraggingRef = React.useRef(false);
  const hasDraggedRef = React.useRef(false);
  const startXRef = React.useRef(0);
  const scrollLeftRef = React.useRef(0);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el || e.button !== 0) return;
    isDraggingRef.current = true;
    hasDraggedRef.current = false;
    startXRef.current = e.pageX - el.offsetLeft;
    scrollLeftRef.current = el.scrollLeft;
  };

  React.useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current || !scrollContainerRef.current) return;
      const el = scrollContainerRef.current;
      const x = e.pageX - el.offsetLeft;
      const delta = x - startXRef.current;
      if (Math.abs(delta) > 5) {
        hasDraggedRef.current = true;
      }
      if (hasDraggedRef.current) {
        el.scrollLeft = scrollLeftRef.current - delta;
      }
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      setTimeout(() => {
        hasDraggedRef.current = false;
      }, 0);
    };

    const handleWheel = (e: WheelEvent) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };

    const el = scrollContainerRef.current;
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    el?.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      el?.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const handleTabClick = (id: string) => {
    if (hasDraggedRef.current) return;
    onCategoryChange(id);
  };

  return (
    <div className="flex items-center gap-2 w-full">
      <div
        ref={scrollContainerRef}
        onMouseDown={handleMouseDown}
        className="flex-1 min-w-0 overflow-x-auto no-scrollbar touch-pan-x whitespace-nowrap select-none cursor-grab active:cursor-grabbing"
      >
        <div className="flex space-x-2 pb-1">
          <Button
            type="button"
            variant={activeCategoryId === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => handleTabClick('all')}
            className="rounded-full shrink-0"
          >
            All
          </Button>
          <Button
            type="button"
            variant={activeCategoryId === 'uncategorized' ? 'default' : 'outline'}
            size="sm"
            onClick={() => handleTabClick('uncategorized')}
            className="rounded-full shrink-0"
          >
            Uncategorized
          </Button>
          {categories.map((cat) => (
            <Button
              key={cat.id}
              type="button"
              variant={activeCategoryId === cat.id ? 'default' : 'outline'}
              size="sm"
              onClick={() => handleTabClick(cat.id)}
              className="rounded-full shrink-0"
            >
              {cat.name}
            </Button>
          ))}
        </div>
      </div>
      {onAddCategory && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onAddCategory}
          className="rounded-full shrink-0 gap-1 mb-1"
          title="Add note category"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Category</span>
        </Button>
      )}
    </div>
  );
}
