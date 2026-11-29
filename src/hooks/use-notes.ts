'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getNotes as getNotesFromDb,
  createNote as createNoteInDb,
  updateNote as updateNoteInDb,
  deleteNote as deleteNoteInDb,
  getNoteCategories as getNoteCategoriesFromDb,
  createNoteCategory as createNoteCategoryInDb,
  updateNoteCategory as updateNoteCategoryInDb,
  deleteNoteCategory as deleteNoteCategoryInDb,
} from '@/lib/notes';
import { getCache, getCacheTimestamp, setCache } from '@/lib/cache-utils';
import {
  createOptimisticId,
  isOptimisticId,
  mergeBackgroundWithPending,
  prependOptimisticItem,
  reconcileOptimisticItem,
  removeOptimisticItem,
} from '@/lib/workspace-helpers';
import type { Note, NoteCategory } from '@/types';

// --- Query Keys ---
const noteKeys = {
  all: (userId: string) => ['notes', userId] as const,
  list: (userId: string) => [...noteKeys.all(userId), 'list'] as const,
  categories: (userId: string) => [...noteKeys.all(userId), 'categories'] as const,
};

// --- Notes Hooks ---

export function useNotes(userId: string | null | undefined) {
  const queryKey = noteKeys.list(userId!);
  const queryClient = useQueryClient();
  const cacheKey = `notes_${userId}`;

  const queryFn = async () => {
    const data = await getNotesFromDb(userId!);
    const currentCached = queryClient.getQueryData<Note[]>(queryKey) ?? getCache<Note[]>(cacheKey) ?? undefined;
    const merged = mergeBackgroundWithPending(data, currentCached);
    setCache(cacheKey, merged);
    return merged;
  };

  return useQuery({
    queryKey,
    queryFn,
    enabled: !!userId,
    initialData: () => (userId ? getCache<Note[]>(cacheKey) ?? undefined : undefined),
    initialDataUpdatedAt: () => (userId ? getCacheTimestamp(cacheKey) : undefined),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 60 * 24,
  });
}

type CreateNotePayload = Parameters<typeof createNoteInDb>[1];

export function useCreateNote(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = noteKeys.list(userId!);
  const cacheKey = `notes_${userId}`;

  return useMutation({
    mutationFn: (newNoteData: CreateNotePayload) => {
      if (!userId) throw new Error('User not authenticated');
      return createNoteInDb(userId, newNoteData);
    },
    onMutate: (newNoteData) => {
      void queryClient.cancelQueries({ queryKey });
      const previousNotes = queryClient.getQueryData<Note[]>(queryKey) ?? getCache<Note[]>(cacheKey) ?? [];
      const tempId = createOptimisticId('note');
      const nowIso = new Date().toISOString();

      const optimisticNote: Note = {
        id: tempId,
        title: newNoteData.title,
        description: newNoteData.description || '',
        categoryId: newNoteData.categoryId || 'uncategorized',
        isLocked: false,
        createdBy: userId || '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextNotes = prependOptimisticItem(previousNotes, optimisticNote);
      queryClient.setQueryData<Note[]>(queryKey, nextNotes);
      if (userId) setCache(cacheKey, nextNotes);

      return { tempId };
    },
    onError: (_err, _newNote, context) => {
      if (!context?.tempId) return;
      const updated = removeOptimisticItem(queryClient.getQueryData<Note[]>(queryKey), context.tempId);
      queryClient.setQueryData<Note[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
    },
    onSuccess: (newNote, _vars, context) => {
      const current = queryClient.getQueryData<Note[]>(queryKey) ?? getCache<Note[]>(cacheKey) ?? [];
      const updated = context?.tempId
        ? reconcileOptimisticItem(current, context.tempId, newNote)
        : prependOptimisticItem(current, newNote);
      queryClient.setQueryData<Note[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
    },
  });
}

type UpdateNotePayload = { id: string; updates: Parameters<typeof updateNoteInDb>[2] };

export function useUpdateNote(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = noteKeys.list(userId!);
  const cacheKey = `notes_${userId}`;

  return useMutation({
    mutationFn: async ({ id, updates }: UpdateNotePayload) => {
      if (!userId) throw new Error('User not authenticated');
      if (isOptimisticId(id)) return null;
      return updateNoteInDb(userId, id, updates);
    },
    onMutate: ({ id, updates }) => {
      void queryClient.cancelQueries({ queryKey });
      const previousNotes = queryClient.getQueryData<Note[]>(queryKey) ?? getCache<Note[]>(cacheKey) ?? [];
      const nextNotes = previousNotes.map((note) =>
        note.id === id ? { ...note, ...updates, updatedAt: new Date().toISOString() } : note
      );
      queryClient.setQueryData<Note[]>(queryKey, nextNotes);
      if (userId) setCache(cacheKey, nextNotes);
      return { previousNotes };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousNotes) {
        queryClient.setQueryData(queryKey, context.previousNotes);
        if (userId) setCache(cacheKey, context.previousNotes);
      }
    },
    onSuccess: (updatedNote) => {
      if (!updatedNote) return;
      const current = queryClient.getQueryData<Note[]>(queryKey) ?? getCache<Note[]>(cacheKey) ?? [];
      const updatedNotes = current.map((note) => (note.id === updatedNote.id ? updatedNote : note));
      queryClient.setQueryData<Note[]>(queryKey, updatedNotes);
      if (userId) setCache(cacheKey, updatedNotes);
    },
  });
}

export function useDeleteNote(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = noteKeys.list(userId!);
  const cacheKey = `notes_${userId}`;

  return useMutation({
    mutationFn: async (noteId: string) => {
      if (!userId) throw new Error('User not authenticated');
      if (isOptimisticId(noteId)) return true;
      return deleteNoteInDb(userId, noteId);
    },
    onMutate: (noteId) => {
      void queryClient.cancelQueries({ queryKey });
      const previousNotes = queryClient.getQueryData<Note[]>(queryKey) ?? getCache<Note[]>(cacheKey) ?? [];
      const nextNotes = previousNotes.filter((note) => note.id !== noteId);
      queryClient.setQueryData<Note[]>(queryKey, nextNotes);
      if (userId) setCache(cacheKey, nextNotes);
      return { previousNotes };
    },
    onError: (_err, _noteId, context) => {
      if (context?.previousNotes) {
        queryClient.setQueryData(queryKey, context.previousNotes);
        if (userId) setCache(cacheKey, context.previousNotes);
      }
    },
  });
}

// --- Note Categories Hooks ---

export function useNoteCategories(userId: string | null | undefined) {
  const queryKey = noteKeys.categories(userId!);
  const queryClient = useQueryClient();
  const cacheKey = `note_categories_${userId}`;

  const queryFn = async () => {
    const data = await getNoteCategoriesFromDb(userId!);
    const currentCached =
      queryClient.getQueryData<NoteCategory[]>(queryKey) ?? getCache<NoteCategory[]>(cacheKey) ?? undefined;
    const merged = mergeBackgroundWithPending(data, currentCached);
    setCache(cacheKey, merged);
    return merged;
  };

  return useQuery<NoteCategory[]>({
    queryKey,
    queryFn,
    enabled: !!userId,
    initialData: () => (userId ? getCache<NoteCategory[]>(cacheKey) ?? undefined : undefined),
    initialDataUpdatedAt: () => (userId ? getCacheTimestamp(cacheKey) : undefined),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 60 * 24,
  });
}

type CreateNoteCategoryPayload = Parameters<typeof createNoteCategoryInDb>[1];

export function useCreateNoteCategory(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = noteKeys.categories(userId!);
  const cacheKey = `note_categories_${userId}`;

  return useMutation({
    mutationFn: (data: CreateNoteCategoryPayload) => {
      if (!userId) throw new Error('User not authenticated');
      return createNoteCategoryInDb(userId, data);
    },
    onMutate: (data) => {
      void queryClient.cancelQueries({ queryKey });
      const previousCategories =
        queryClient.getQueryData<NoteCategory[]>(queryKey) ?? getCache<NoteCategory[]>(cacheKey) ?? [];
      const tempId = createOptimisticId('notecat');
      const nowIso = new Date().toISOString();

      const optimisticCategory: NoteCategory = {
        id: tempId,
        name: data.name,
        createdBy: userId || '',
        createdAt: nowIso,
      };

      const nextCategories = [...previousCategories, optimisticCategory];
      queryClient.setQueryData<NoteCategory[]>(queryKey, nextCategories);
      if (userId) setCache(cacheKey, nextCategories);

      return { tempId };
    },
    onError: (_err, _vars, context) => {
      if (!context?.tempId) return;
      const updated = removeOptimisticItem(queryClient.getQueryData<NoteCategory[]>(queryKey), context.tempId);
      queryClient.setQueryData<NoteCategory[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
    },
    onSuccess: (newCategory, _vars, context) => {
      const current =
        queryClient.getQueryData<NoteCategory[]>(queryKey) ?? getCache<NoteCategory[]>(cacheKey) ?? [];
      const updated = context?.tempId
        ? reconcileOptimisticItem(current, context.tempId, newCategory)
        : [...current, newCategory];
      queryClient.setQueryData<NoteCategory[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
    },
  });
}

type UpdateNoteCategoryPayload = { id: string; name: string };

export function useUpdateNoteCategory(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = noteKeys.categories(userId!);
  const cacheKey = `note_categories_${userId}`;

  return useMutation({
    mutationFn: async ({ id, name }: UpdateNoteCategoryPayload) => {
      if (!userId) throw new Error('User not authenticated');
      if (isOptimisticId(id)) return null;
      return updateNoteCategoryInDb(userId, id, { name });
    },
    onMutate: ({ id, name }) => {
      void queryClient.cancelQueries({ queryKey });
      const previousCategories =
        queryClient.getQueryData<NoteCategory[]>(queryKey) ?? getCache<NoteCategory[]>(cacheKey) ?? [];
      const nextCategories = previousCategories.map((cat) => (cat.id === id ? { ...cat, name } : cat));
      queryClient.setQueryData<NoteCategory[]>(queryKey, nextCategories);
      if (userId) setCache(cacheKey, nextCategories);
      return { previousCategories };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousCategories) {
        queryClient.setQueryData<NoteCategory[]>(queryKey, context.previousCategories);
        if (userId) setCache(cacheKey, context.previousCategories);
      }
    },
    onSuccess: (updatedCategory) => {
      if (!updatedCategory) return;
      const current =
        queryClient.getQueryData<NoteCategory[]>(queryKey) ?? getCache<NoteCategory[]>(cacheKey) ?? [];
      const updatedCategories = current.map((category) =>
        category.id === updatedCategory.id ? updatedCategory : category
      );
      queryClient.setQueryData<NoteCategory[]>(queryKey, updatedCategories);
      if (userId) setCache(cacheKey, updatedCategories);
    },
  });
}

export function useDeleteNoteCategory(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const categoriesKey = noteKeys.categories(userId!);
  const notesKey = noteKeys.list(userId!);
  const categoriesCacheKey = `note_categories_${userId}`;
  const notesCacheKey = `notes_${userId}`;

  return useMutation({
    mutationFn: async (categoryId: string) => {
      if (!userId) throw new Error('User not authenticated');
      if (isOptimisticId(categoryId)) return true;
      return deleteNoteCategoryInDb(userId, categoryId);
    },
    onMutate: (categoryId) => {
      void queryClient.cancelQueries({ queryKey: categoriesKey });
      void queryClient.cancelQueries({ queryKey: notesKey });
      const previousCategories =
        queryClient.getQueryData<NoteCategory[]>(categoriesKey) ?? getCache<NoteCategory[]>(categoriesCacheKey) ?? [];
      const previousNotes =
        queryClient.getQueryData<Note[]>(notesKey) ?? getCache<Note[]>(notesCacheKey) ?? [];

      const nextCategories = previousCategories.filter((category) => category.id !== categoryId);
      const nextNotes = previousNotes.map((n) =>
        n.categoryId === categoryId ? { ...n, categoryId: 'uncategorized' } : n
      );

      queryClient.setQueryData<NoteCategory[]>(categoriesKey, nextCategories);
      queryClient.setQueryData<Note[]>(notesKey, nextNotes);
      if (userId) {
        setCache(categoriesCacheKey, nextCategories);
        setCache(notesCacheKey, nextNotes);
      }

      return { previousCategories, previousNotes };
    },
    onError: (_err, _categoryId, context) => {
      if (context?.previousCategories) {
        queryClient.setQueryData<NoteCategory[]>(categoriesKey, context.previousCategories);
        if (userId) setCache(categoriesCacheKey, context.previousCategories);
      }
      if (context?.previousNotes) {
        queryClient.setQueryData<Note[]>(notesKey, context.previousNotes);
        if (userId) setCache(notesCacheKey, context.previousNotes);
      }
    },
  });
}