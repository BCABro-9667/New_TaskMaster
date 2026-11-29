'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Url, UrlCategory } from '@/types';
import { 
    getUrls as getUrlsFromDb, 
    createUrl as createUrlInDb, 
    updateUrl as updateUrlInDb, 
    deleteUrl as deleteUrlInDb, 
    getUrlCategories as getUrlCategoriesFromDb, 
    createUrlCategory as createUrlCategoryInDb, 
    updateUrlCategory as updateUrlCategoryInDb, 
    deleteUrlCategory as deleteUrlCategoryInDb 
} from '@/lib/url-storage';
import { getCache, getCacheTimestamp, setCache } from '@/lib/cache-utils';
import {
  createOptimisticId,
  isOptimisticId,
  mergeBackgroundWithPending,
  prependOptimisticItem,
  reconcileOptimisticItem,
  removeOptimisticItem,
} from '@/lib/workspace-helpers';

// --- Query Keys ---
const urlStorageKeys = {
  all: (userId: string) => ['urlStorage', userId] as const,
  urls: (userId: string) => [...urlStorageKeys.all(userId), 'urls'] as const,
  categories: (userId: string) => [...urlStorageKeys.all(userId), 'categories'] as const,
};

// --- Custom Hooks ---

// URLs
export function useUrls(userId: string | null | undefined) {
  const queryKey = urlStorageKeys.urls(userId!);
  const queryClient = useQueryClient();
  const cacheKey = `urls_${userId}`;

  const queryFn = async () => {
    const data = await getUrlsFromDb(userId!);
    const currentCached = queryClient.getQueryData<Url[]>(queryKey) ?? getCache<Url[]>(cacheKey) ?? undefined;
    const merged = mergeBackgroundWithPending(data, currentCached);
    setCache(cacheKey, merged);
    return merged;
  };

  return useQuery<Url[]>({
    queryKey,
    queryFn,
    enabled: !!userId,
    initialData: () => (userId ? getCache<Url[]>(cacheKey) ?? undefined : undefined),
    initialDataUpdatedAt: () => (userId ? getCacheTimestamp(cacheKey) : undefined),
    staleTime: 1000 * 60 * 5, // 5 minutes
    gcTime: 1000 * 60 * 60 * 24, // 24 hours
  });
}

type CreateUrlPayload = Parameters<typeof createUrlInDb>[1];

export function useCreateUrl(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = urlStorageKeys.urls(userId!);
  const cacheKey = `urls_${userId}`;

  return useMutation({
    mutationFn: (newUrlData: CreateUrlPayload) => {
      if (!userId) throw new Error("User not authenticated");
      return createUrlInDb(userId, newUrlData);
    },
    onMutate: (newUrlData) => {
      void queryClient.cancelQueries({ queryKey });
      const previousUrls = queryClient.getQueryData<Url[]>(queryKey) ?? getCache<Url[]>(cacheKey) ?? [];
      const tempId = createOptimisticId('url');
      const nowIso = new Date().toISOString();

      const optimisticUrl: Url = {
        id: tempId,
        title: newUrlData.title,
        url: newUrlData.url,
        categoryId: newUrlData.categoryId || 'uncategorized',
        createdBy: userId || '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextUrls = prependOptimisticItem(previousUrls, optimisticUrl);
      queryClient.setQueryData<Url[]>(queryKey, nextUrls);
      if (userId) setCache(cacheKey, nextUrls);

      return { tempId };
    },
    onError: (_err, _vars, context) => {
      if (!context?.tempId) return;
      const updated = removeOptimisticItem(queryClient.getQueryData<Url[]>(queryKey), context.tempId);
      queryClient.setQueryData<Url[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
    },
    onSuccess: (newUrl, _vars, context) => {
      const current = queryClient.getQueryData<Url[]>(queryKey) ?? getCache<Url[]>(cacheKey) ?? [];
      const updated = context?.tempId
        ? reconcileOptimisticItem(current, context.tempId, newUrl)
        : prependOptimisticItem(current, newUrl);
      queryClient.setQueryData<Url[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
    },
  });
}

type UpdateUrlPayload = { id: string; updates: Partial<CreateUrlPayload> };

export function useUpdateUrl(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = urlStorageKeys.urls(userId!);
  const cacheKey = `urls_${userId}`;

  return useMutation({
    mutationFn: async ({ id, updates }: UpdateUrlPayload) => {
      if (!userId) throw new Error("User not authenticated");
      if (isOptimisticId(id)) return null;
      return updateUrlInDb(userId, id, updates);
    },
    onMutate: ({ id, updates }) => {
      void queryClient.cancelQueries({ queryKey });
      const previousUrls = queryClient.getQueryData<Url[]>(queryKey) ?? getCache<Url[]>(cacheKey) ?? [];
      const nextUrls = previousUrls.map((url) =>
        url.id === id ? { ...url, ...updates, updatedAt: new Date().toISOString() } : url
      );
      queryClient.setQueryData<Url[]>(queryKey, nextUrls);
      if (userId) setCache(cacheKey, nextUrls);

      return { previousUrls };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousUrls) {
        queryClient.setQueryData<Url[]>(queryKey, context.previousUrls);
        if (userId) setCache(cacheKey, context.previousUrls);
      }
    },
    onSuccess: (updatedUrl) => {
      if (!updatedUrl) return;
      const current = queryClient.getQueryData<Url[]>(queryKey) ?? getCache<Url[]>(cacheKey) ?? [];
      const updatedUrls = current.map((url) => (url.id === updatedUrl.id ? updatedUrl : url));
      queryClient.setQueryData<Url[]>(queryKey, updatedUrls);
      if (userId) setCache(cacheKey, updatedUrls);
    },
  });
}


export function useDeleteUrl(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = urlStorageKeys.urls(userId!);
  const cacheKey = `urls_${userId}`;

  return useMutation({
    mutationFn: async (urlId: string) => {
      if (!userId) throw new Error("User not authenticated");
      if (isOptimisticId(urlId)) return true;
      return deleteUrlInDb(userId, urlId);
    },
    onMutate: (urlId) => {
      void queryClient.cancelQueries({ queryKey });
      const previousUrls = queryClient.getQueryData<Url[]>(queryKey) ?? getCache<Url[]>(cacheKey) ?? [];
      const nextUrls = previousUrls.filter((url) => url.id !== urlId);
      queryClient.setQueryData<Url[]>(queryKey, nextUrls);
      if (userId) setCache(cacheKey, nextUrls);

      return { previousUrls };
    },
    onError: (_err, _urlId, context) => {
      if (context?.previousUrls) {
        queryClient.setQueryData<Url[]>(queryKey, context.previousUrls);
        if (userId) setCache(cacheKey, context.previousUrls);
      }
    },
  });
}

// Categories
export function useUrlCategories(userId: string | null | undefined) {
  const queryKey = urlStorageKeys.categories(userId!);
  const queryClient = useQueryClient();
  const cacheKey = `url_categories_${userId}`;

  const queryFn = async () => {
    const data = await getUrlCategoriesFromDb(userId!);
    const currentCached =
      queryClient.getQueryData<UrlCategory[]>(queryKey) ?? getCache<UrlCategory[]>(cacheKey) ?? undefined;
    const merged = mergeBackgroundWithPending(data, currentCached);
    setCache(cacheKey, merged);
    return merged;
  };

  return useQuery<UrlCategory[]>({
    queryKey,
    queryFn,
    enabled: !!userId,
    initialData: () => (userId ? getCache<UrlCategory[]>(cacheKey) ?? undefined : undefined),
    initialDataUpdatedAt: () => (userId ? getCacheTimestamp(cacheKey) : undefined),
    staleTime: 1000 * 60 * 5, // 5 minutes
    gcTime: 1000 * 60 * 60 * 24, // 24 hours
  });
}

type CreateUrlCategoryPayload = Parameters<typeof createUrlCategoryInDb>[1];

export function useCreateUrlCategory(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = urlStorageKeys.categories(userId!);
  const cacheKey = `url_categories_${userId}`;

  return useMutation({
    mutationFn: (data: CreateUrlCategoryPayload) => {
      if (!userId) throw new Error("User not authenticated");
      return createUrlCategoryInDb(userId, data);
    },
    onMutate: (data) => {
      void queryClient.cancelQueries({ queryKey });
      const previousCategories =
        queryClient.getQueryData<UrlCategory[]>(queryKey) ?? getCache<UrlCategory[]>(cacheKey) ?? [];
      const tempId = createOptimisticId('cat');
      const nowIso = new Date().toISOString();

      const optimisticCategory: UrlCategory = {
        id: tempId,
        name: data.name,
        createdBy: userId || '',
        createdAt: nowIso,
      };

      const nextCategories = [...previousCategories, optimisticCategory];
      queryClient.setQueryData<UrlCategory[]>(queryKey, nextCategories);
      if (userId) setCache(cacheKey, nextCategories);

      return { tempId };
    },
    onError: (_err, _vars, context) => {
      if (!context?.tempId) return;
      const updated = removeOptimisticItem(queryClient.getQueryData<UrlCategory[]>(queryKey), context.tempId);
      queryClient.setQueryData<UrlCategory[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
    },
    onSuccess: (newCategory, _vars, context) => {
      const current =
        queryClient.getQueryData<UrlCategory[]>(queryKey) ?? getCache<UrlCategory[]>(cacheKey) ?? [];
      const updated = context?.tempId
        ? reconcileOptimisticItem(current, context.tempId, newCategory)
        : [...current, newCategory];
      queryClient.setQueryData<UrlCategory[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
    },
  });
}

type UpdateUrlCategoryPayload = { id: string; name: string };

export function useUpdateUrlCategory(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = urlStorageKeys.categories(userId!);
  const cacheKey = `url_categories_${userId}`;

  return useMutation({
    mutationFn: async ({ id, name }: UpdateUrlCategoryPayload) => {
      if (!userId) throw new Error("User not authenticated");
      if (isOptimisticId(id)) return null;
      return updateUrlCategoryInDb(userId, id, { name });
    },
    onMutate: ({ id, name }) => {
      void queryClient.cancelQueries({ queryKey });
      const previousCategories =
        queryClient.getQueryData<UrlCategory[]>(queryKey) ?? getCache<UrlCategory[]>(cacheKey) ?? [];
      const nextCategories = previousCategories.map((cat) =>
        cat.id === id ? { ...cat, name } : cat
      );
      queryClient.setQueryData<UrlCategory[]>(queryKey, nextCategories);
      if (userId) setCache(cacheKey, nextCategories);

      return { previousCategories };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousCategories) {
        queryClient.setQueryData<UrlCategory[]>(queryKey, context.previousCategories);
        if (userId) setCache(cacheKey, context.previousCategories);
      }
    },
    onSuccess: (updatedCategory) => {
      if (!updatedCategory) return;
      const current =
        queryClient.getQueryData<UrlCategory[]>(queryKey) ?? getCache<UrlCategory[]>(cacheKey) ?? [];
      const updatedCategories = current.map((category) =>
        category.id === updatedCategory.id ? updatedCategory : category
      );
      queryClient.setQueryData<UrlCategory[]>(queryKey, updatedCategories);
      if (userId) setCache(cacheKey, updatedCategories);
    },
  });
}

export function useDeleteUrlCategory(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const categoriesKey = urlStorageKeys.categories(userId!);
  const urlsKey = urlStorageKeys.urls(userId!);
  const categoriesCacheKey = `url_categories_${userId}`;
  const urlsCacheKey = `urls_${userId}`;

  return useMutation({
    mutationFn: async (categoryId: string) => {
      if (!userId) throw new Error("User not authenticated");
      if (isOptimisticId(categoryId)) return true;
      return deleteUrlCategoryInDb(userId, categoryId);
    },
    onMutate: (categoryId) => {
      void queryClient.cancelQueries({ queryKey: categoriesKey });
      void queryClient.cancelQueries({ queryKey: urlsKey });
      const previousCategories =
        queryClient.getQueryData<UrlCategory[]>(categoriesKey) ?? getCache<UrlCategory[]>(categoriesCacheKey) ?? [];
      const previousUrls =
        queryClient.getQueryData<Url[]>(urlsKey) ?? getCache<Url[]>(urlsCacheKey) ?? [];

      const nextCategories = previousCategories.filter((category) => category.id !== categoryId);
      const nextUrls = previousUrls.map((u) =>
        u.categoryId === categoryId ? { ...u, categoryId: 'uncategorized' } : u
      );

      queryClient.setQueryData<UrlCategory[]>(categoriesKey, nextCategories);
      queryClient.setQueryData<Url[]>(urlsKey, nextUrls);
      if (userId) {
        setCache(categoriesCacheKey, nextCategories);
        setCache(urlsCacheKey, nextUrls);
      }

      return { previousCategories, previousUrls };
    },
    onError: (_err, _categoryId, context) => {
      if (context?.previousCategories) {
        queryClient.setQueryData<UrlCategory[]>(categoriesKey, context.previousCategories);
        if (userId) setCache(categoriesCacheKey, context.previousCategories);
      }
      if (context?.previousUrls) {
        queryClient.setQueryData<Url[]>(urlsKey, context.previousUrls);
        if (userId) setCache(urlsCacheKey, context.previousUrls);
      }
    },
  });
}