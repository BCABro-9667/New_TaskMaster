export const AUTO_LINK_URL_REGEX = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+\.[^\s<>"']+)/gi;

export function normalizeVideoUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(
      trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`
    );
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (parsed.pathname.startsWith('/shorts/')) {
        const id = parsed.pathname.split('/shorts/')[1]?.split('/')[0];
        if (id) return `https://www.youtube.com/embed/${id}`;
      }
    }
    if (parsed.hostname === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
    if (parsed.hostname.includes('vimeo.com') && !parsed.hostname.includes('player.vimeo.com')) {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      if (id && /^\d+$/.test(id)) return `https://player.vimeo.com/video/${id}`;
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export interface UrlMatch {
  text: string;
  href: string;
  startIndex: number;
  endIndex: number;
}

export function findUrlsInText(text: string, onlyCompletedWords: boolean): UrlMatch[] {
  if (!text) return [];
  const matches: UrlMatch[] = [];
  AUTO_LINK_URL_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = AUTO_LINK_URL_REGEX.exec(text)) !== null) {
    const matchedText = match[0];
    const startIndex = match.index;
    const endIndex = startIndex + matchedText.length;

    const nextChar = text[endIndex];
    if (onlyCompletedWords && nextChar !== ' ' && nextChar !== '\n' && nextChar !== '\t') {
      continue;
    }

    const href =
      matchedText.startsWith('http://') || matchedText.startsWith('https://')
        ? matchedText
        : `https://${matchedText}`;

    matches.push({ text: matchedText, href, startIndex, endIndex });
  }
  return matches;
}

export const UNASSIGNED_FILTER_ID = '__unassigned__';

export interface FilterableTaskLike {
  title: string;
  assignedTo?: { id?: string; name?: string } | null;
}

export function filterTasksByAssigneeAndSearch<T extends FilterableTaskLike>(
  tasks: T[],
  searchTerm: string,
  selectedAssigneeIds: string[]
): T[] {
  const normalizedQuery = searchTerm.trim().toLowerCase();

  return tasks.filter((task) => {
    const matchesSearch =
      !normalizedQuery ||
      task.title.toLowerCase().includes(normalizedQuery) ||
      (task.assignedTo?.name?.toLowerCase().includes(normalizedQuery) ?? false);

    if (!matchesSearch) return false;

    if (selectedAssigneeIds.length === 0) return true;

    const assignedId = task.assignedTo?.id;
    if (!assignedId) {
      return selectedAssigneeIds.includes(UNASSIGNED_FILTER_ID);
    }

    return selectedAssigneeIds.includes(assignedId);
  });
}

export interface SortableTaskLike {
  isPinned?: boolean;
  createdAt: string | Date;
  assignedTo?: { name?: string } | null;
}

export function sortTasksWithPinned<T extends SortableTaskLike>(
  tasks: T[],
  sortOption: string
): T[] {
  return [...tasks].sort((a, b) => {
    if (!!a.isPinned !== !!b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    if (sortOption === 'assigneeNameAsc') {
      const nameA = a.assignedTo?.name || 'zzzz';
      const nameB = b.assignedTo?.name || 'zzzz';
      return nameA.localeCompare(nameB);
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export const OPTIMISTIC_ID_PREFIX = '__optimistic__';

export function createOptimisticId(kind: string = 'item'): string {
  return `${OPTIMISTIC_ID_PREFIX}${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function isOptimisticId(id: string | undefined | null): boolean {
  return typeof id === 'string' && id.startsWith(OPTIMISTIC_ID_PREFIX);
}

export function prependOptimisticItem<T extends { id: string }>(
  items: T[] | undefined,
  optimisticItem: T
): T[] {
  const current = items ?? [];
  return [optimisticItem, ...current.filter((item) => item.id !== optimisticItem.id)];
}

export function reconcileOptimisticItem<T extends { id: string }>(
  items: T[] | undefined,
  tempId: string,
  savedItem: T
): T[] {
  const current = items ?? [];
  const hasTemp = current.some((item) => item.id === tempId);
  if (!hasTemp) {
    return [savedItem, ...current.filter((item) => item.id !== savedItem.id)];
  }
  return current
    .filter((item) => item.id !== savedItem.id || item.id === tempId)
    .map((item) => (item.id === tempId ? savedItem : item));
}

export function removeOptimisticItem<T extends { id: string }>(
  items: T[] | undefined,
  tempId: string
): T[] {
  return (items ?? []).filter((item) => item.id !== tempId);
}

export function mergeBackgroundWithPending<T extends { id: string }>(
  freshItems: T[],
  currentCachedItems: T[] | undefined
): T[] {
  const pendingOptimistic = (currentCachedItems ?? []).filter((item) => isOptimisticId(item.id));
  if (pendingOptimistic.length === 0) return freshItems;
  const freshIds = new Set(freshItems.map((item) => item.id));
  const uniquePending = pendingOptimistic.filter((item) => !freshIds.has(item.id));
  return [...uniquePending, ...freshItems];
}

export function truncateTextWithEllipsis(text: string, maxChars: number): string {
  if (!text) return '';
  if (maxChars <= 0) return '';
  return text.length > maxChars ? `${text.substring(0, maxChars)}...` : text;
}

export function countTasksByAssignee(
  tasks: Array<{ assignedTo?: { id?: string } | null }>
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const task of tasks) {
    const id = task.assignedTo?.id;
    if (id) {
      counts[id] = (counts[id] || 0) + 1;
    }
  }
  return counts;
}

export interface FilterableNoteLike {
  title: string;
  description?: string;
  categoryId?: string;
}

export function filterNotesByCategoryAndSearch<T extends FilterableNoteLike>(
  notes: T[],
  activeCategoryId: string,
  searchTerm: string
): T[] {
  const normalizedQuery = searchTerm.trim().toLowerCase();
  return notes.filter((note) => {
    const matchesCategory =
      activeCategoryId === 'all' ||
      (activeCategoryId === 'uncategorized'
        ? !note.categoryId || note.categoryId === 'uncategorized'
        : note.categoryId === activeCategoryId);

    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;

    return (
      note.title.toLowerCase().includes(normalizedQuery) ||
      (note.description?.toLowerCase().includes(normalizedQuery) ?? false)
    );
  });
}
