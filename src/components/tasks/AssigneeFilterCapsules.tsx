'use client';

import * as React from 'react';
import type { Assignee } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { UNASSIGNED_FILTER_ID } from '@/lib/workspace-helpers';

interface AssigneeFilterCapsulesProps {
  assignees: Assignee[];
  selectedAssigneeIds: string[];
  totalPendingCount: number;
  countsByAssignee: Record<string, number>;
  unassignedCount: number;
  onSelectFilter: (filterId: string) => void;
}

export function AssigneeFilterCapsules({
  assignees,
  selectedAssigneeIds,
  totalPendingCount,
  countsByAssignee,
  unassignedCount,
  onSelectFilter,
}: AssigneeFilterCapsulesProps) {
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const isDraggingRef = React.useRef(false);
  const hasDraggedRef = React.useRef(false);
  const startXRef = React.useRef(0);
  const scrollLeftRef = React.useRef(0);

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + (parts[parts.length - 1][0] || '')).toUpperCase();
  };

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

  const handleCapsuleClick = (filterId: string) => {
    if (hasDraggedRef.current) return;
    onSelectFilter(filterId);
  };

  return (
    <div
      ref={scrollContainerRef}
      role="group"
      aria-label="Filter tasks by assignee category"
      onMouseDown={handleMouseDown}
      className="flex flex-nowrap items-center gap-2 pt-1 overflow-x-auto no-scrollbar touch-pan-x whitespace-nowrap select-none cursor-grab active:cursor-grabbing w-full"
    >
      <button
        type="button"
        onClick={() => handleCapsuleClick('all')}
        aria-pressed={selectedAssigneeIds.length === 0}
        className={cn(
          'inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-200 ease-out border hover:-translate-y-0.5 active:scale-[0.97]',
          selectedAssigneeIds.length === 0
            ? 'bg-primary text-primary-foreground border-primary shadow-sm hover:shadow-md'
            : 'bg-card text-foreground border-border hover:bg-muted/70 hover:border-primary/40'
        )}
      >
        <Users className="h-3.5 w-3.5" />
        <span>All</span>
      </button>

      {assignees.map((assignee) => {
        const isSelected = selectedAssigneeIds.includes(assignee.id);
        return (
          <button
            key={assignee.id}
            type="button"
            onClick={() => handleCapsuleClick(assignee.id)}
            aria-pressed={isSelected}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 rounded-full pl-1.5 pr-3.5 py-1 text-sm font-medium transition-all duration-200 ease-out border hover:-translate-y-0.5 active:scale-[0.97]',
              isSelected
                ? 'bg-primary text-primary-foreground border-primary shadow-sm hover:shadow-md'
                : 'bg-card text-foreground border-border hover:bg-muted/70 hover:border-primary/40'
            )}
          >
            <Avatar className="h-6 w-6">
              {assignee.profileImageUrl && (
                <AvatarImage src={assignee.profileImageUrl} alt={assignee.name} className="object-cover" />
              )}
              <AvatarFallback
                className={cn(
                  'text-[10px] font-semibold',
                  isSelected
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : 'bg-primary/10 text-primary'
                )}
              >
                {getInitials(assignee.name)}
              </AvatarFallback>
            </Avatar>
            <span className="truncate max-w-[140px]">{assignee.name}</span>
          </button>
        );
      })}

      {(unassignedCount > 0 || selectedAssigneeIds.includes(UNASSIGNED_FILTER_ID)) && (
        <button
          type="button"
          onClick={() => handleCapsuleClick(UNASSIGNED_FILTER_ID)}
          aria-pressed={selectedAssigneeIds.includes(UNASSIGNED_FILTER_ID)}
          className={cn(
            'inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-200 ease-out border hover:-translate-y-0.5 active:scale-[0.97]',
            selectedAssigneeIds.includes(UNASSIGNED_FILTER_ID)
              ? 'bg-primary text-primary-foreground border-primary shadow-sm hover:shadow-md'
              : 'bg-card text-foreground border-border hover:bg-muted/70 hover:border-primary/40'
          )}
        >
          <span>Unassigned</span>
        </button>
      )}
    </div>
  );
}
