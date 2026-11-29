'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
    getTasks as getTasksFromDb, 
    createTask as createTaskInDb, 
    updateTask as updateTaskInDb, 
    deleteTask as deleteTaskInDb, 
    getAssignees as getAssigneesFromDb,
    createAssignee as createAssigneeInDb,
    deleteCompletedTasks as deleteCompletedTasksInDb 
} from '@/lib/tasks';
import { getCache, getCacheTimestamp, setCache } from '@/lib/cache-utils';
import {
  createOptimisticId,
  isOptimisticId,
  mergeBackgroundWithPending,
  prependOptimisticItem,
  reconcileOptimisticItem,
  removeOptimisticItem,
} from '@/lib/workspace-helpers';

import type { Task, Assignee, User } from '@/types';


// --- Query Keys ---
const taskKeys = {
  all: (userId: string) => ['tasks', userId] as const,
  list: (userId: string) => [...taskKeys.all(userId), 'list'] as const,
};

const assigneeKeys = {
  all: (userId: string) => ['assignees', userId] as const,
  list: (userId: string) => [...assigneeKeys.all(userId), 'list'] as const,
};


// --- Realtime Sync Hook ---
// Disabled: Socket.IO requires a custom server in Next.js
function useRealtimeSync(_currentUser: User | null) {
  return;
}


// --- Hooks for Tasks ---

export function useTasks(userId: string | null | undefined, currentUser: User | null) {
  const queryKey = taskKeys.list(userId!);
  const queryClient = useQueryClient();
  const cacheKey = `tasks_${userId}`;
  useRealtimeSync(currentUser);

  const queryFn = async () => {
    const data = await getTasksFromDb(userId!);
    const currentCached = queryClient.getQueryData<Task[]>(queryKey) ?? getCache<Task[]>(cacheKey) ?? undefined;
    const merged = mergeBackgroundWithPending(data, currentCached);
    setCache(cacheKey, merged);
    return merged;
  };

  return useQuery({
    queryKey,
    queryFn,
    enabled: !!userId,
    initialData: () => (userId ? getCache<Task[]>(cacheKey) ?? undefined : undefined),
    initialDataUpdatedAt: () => (userId ? getCacheTimestamp(cacheKey) : undefined),
    staleTime: 1000 * 60 * 5, // 5 minutes
    gcTime: 1000 * 60 * 60 * 24, // 24 hours
  });
}

type CreateTaskPayload = Parameters<typeof createTaskInDb>[1];

export function useCreateTask(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = taskKeys.list(userId!);
  const cacheKey = `tasks_${userId}`;

  return useMutation({
    mutationFn: (newTaskData: CreateTaskPayload) => {
      if (!userId) throw new Error("User not authenticated");
      return createTaskInDb(userId, newTaskData);
    },
    onMutate: (newTaskData) => {
      void queryClient.cancelQueries({ queryKey });
      const previousTasks = queryClient.getQueryData<Task[]>(queryKey) ?? getCache<Task[]>(cacheKey) ?? [];
      const assignees =
        queryClient.getQueryData<Assignee[]>(assigneeKeys.list(userId!)) ??
        getCache<Assignee[]>(`assignees_${userId}`) ??
        [];
      const matchedAssignee = newTaskData.assignedTo
        ? assignees.find((a) => a.id === newTaskData.assignedTo)
        : undefined;

      const tempId = createOptimisticId('task');
      const nowIso = new Date().toISOString();

      const optimisticTask: Task = {
        id: tempId,
        title: newTaskData.title,
        description: newTaskData.description || '',
        status: newTaskData.status || 'todo',
        deadline: newTaskData.deadline,
        assignedTo: matchedAssignee,
        createdBy: userId || '',
        isPinned: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextTasks = prependOptimisticItem(previousTasks, optimisticTask);
      queryClient.setQueryData<Task[]>(queryKey, nextTasks);
      if (userId) setCache(cacheKey, nextTasks);

      return { tempId };
    },
    onError: (_err, _newTask, context) => {
      if (!context?.tempId) return;
      const updated = removeOptimisticItem(queryClient.getQueryData<Task[]>(queryKey), context.tempId);
      queryClient.setQueryData<Task[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
    },
    onSuccess: (newTask, _vars, context) => {
      const current = queryClient.getQueryData<Task[]>(queryKey) ?? getCache<Task[]>(cacheKey) ?? [];
      const updated = context?.tempId
        ? reconcileOptimisticItem(current, context.tempId, newTask)
        : prependOptimisticItem(current, newTask);
      queryClient.setQueryData<Task[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
    },
  });
}

type UpdateTaskPayload = { id: string; updates: Parameters<typeof updateTaskInDb>[2] };

export function useUpdateTask(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = taskKeys.list(userId!);
  const cacheKey = `tasks_${userId}`;

  return useMutation({
    mutationFn: async ({ id, updates }: UpdateTaskPayload) => {
      if (!userId) throw new Error("User not authenticated");
      if (isOptimisticId(id)) {
        return null;
      }
      const result = await updateTaskInDb(userId, id, updates);
      if (result === null) {
        throw new Error("Failed to update task. Task not found or you don't have permission to update it.");
      }
      return result;
    },
    onMutate: ({ id, updates }) => {
      void queryClient.cancelQueries({ queryKey });
      const previousTasks = queryClient.getQueryData<Task[]>(queryKey) ?? getCache<Task[]>(cacheKey) ?? [];
      const assignees =
        queryClient.getQueryData<Assignee[]>(assigneeKeys.list(userId!)) ??
        getCache<Assignee[]>(`assignees_${userId}`) ??
        [];

      const nextTasks = previousTasks.map((task) => {
        if (task.id !== id) return task;
        const { assignedTo: nextAssigneeId, ...restUpdates } = updates;
        let nextAssignedTo = task.assignedTo;
        if ('assignedTo' in updates) {
          if (!nextAssigneeId || nextAssigneeId === 'unassigned') {
            nextAssignedTo = undefined;
          } else {
            nextAssignedTo = assignees.find((a) => a.id === nextAssigneeId) ?? task.assignedTo;
          }
        }
        return {
          ...task,
          ...restUpdates,
          assignedTo: nextAssignedTo,
          updatedAt: new Date().toISOString(),
        };
      });

      queryClient.setQueryData<Task[]>(queryKey, nextTasks);
      if (userId) setCache(cacheKey, nextTasks);

      return { previousTasks };
    },
    onError: (error, _variables, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(queryKey, context.previousTasks);
        if (userId) setCache(cacheKey, context.previousTasks);
      }
      console.error("Error in useUpdateTask:", error);
    },
    onSuccess: (updatedTask) => {
      if (!updatedTask) return;
      const current = queryClient.getQueryData<Task[]>(queryKey) ?? getCache<Task[]>(cacheKey) ?? [];
      const updatedTasks = current.map((task) => (task.id === updatedTask.id ? updatedTask : task));
      queryClient.setQueryData<Task[]>(queryKey, updatedTasks);
      if (userId) setCache(cacheKey, updatedTasks);
    },
  });
}

export function useDeleteTask(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = taskKeys.list(userId!);
  const cacheKey = `tasks_${userId}`;

  return useMutation({
    mutationFn: async (taskId: string) => {
      if (!userId) throw new Error("User not authenticated");
      if (isOptimisticId(taskId)) return true;
      return deleteTaskInDb(userId, taskId);
    },
    onMutate: (taskId) => {
      void queryClient.cancelQueries({ queryKey });
      const previousTasks = queryClient.getQueryData<Task[]>(queryKey) ?? getCache<Task[]>(cacheKey) ?? [];
      const nextTasks = previousTasks.filter((task) => task.id !== taskId);
      queryClient.setQueryData<Task[]>(queryKey, nextTasks);
      if (userId) setCache(cacheKey, nextTasks);

      return { previousTasks };
    },
    onError: (_err, _taskId, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(queryKey, context.previousTasks);
        if (userId) setCache(cacheKey, context.previousTasks);
      }
    },
  });
}


export function useDeleteCompletedTasks(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = taskKeys.list(userId!);
  const cacheKey = `tasks_${userId}`;

  return useMutation({
    mutationFn: () => {
      if (!userId) throw new Error("User not authenticated");
      return deleteCompletedTasksInDb(userId);
    },
    onMutate: () => {
      void queryClient.cancelQueries({ queryKey });
      const previousTasks = queryClient.getQueryData<Task[]>(queryKey) ?? getCache<Task[]>(cacheKey) ?? [];
      const nextTasks = previousTasks.filter((task) => task.status !== 'done');
      queryClient.setQueryData<Task[]>(queryKey, nextTasks);
      if (userId) setCache(cacheKey, nextTasks);

      return { previousTasks };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(queryKey, context.previousTasks);
        if (userId) setCache(cacheKey, context.previousTasks);
      }
    },
  });
}


// --- Hooks for Assignees ---

export function useAssignees(userId: string | null | undefined) {
  const queryKey = assigneeKeys.list(userId!);
  const queryClient = useQueryClient();
  const cacheKey = `assignees_${userId}`;

  const queryFn = async () => {
    const data = await getAssigneesFromDb(userId!);
    const currentCached =
      queryClient.getQueryData<Assignee[]>(queryKey) ?? getCache<Assignee[]>(cacheKey) ?? undefined;
    const merged = mergeBackgroundWithPending(data, currentCached);
    setCache(cacheKey, merged);
    return merged;
  };

  return useQuery({
    queryKey,
    queryFn,
    enabled: !!userId,
    initialData: () => (userId ? getCache<Assignee[]>(cacheKey) ?? undefined : undefined),
    initialDataUpdatedAt: () => (userId ? getCacheTimestamp(cacheKey) : undefined),
    staleTime: 1000 * 60 * 5, // 5 minutes
    gcTime: 1000 * 60 * 60 * 24, // 24 hours
  });
}


type CreateAssigneePayload = Parameters<typeof createAssigneeInDb>[1];

export function useCreateAssignee(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = assigneeKeys.list(userId!);
  const cacheKey = `assignees_${userId}`;

  return useMutation({
    mutationFn: (newAssigneeData: CreateAssigneePayload) => {
      if (!userId) throw new Error("User not authenticated");
      return createAssigneeInDb(userId, newAssigneeData);
    },
    onMutate: (newAssigneeData) => {
      void queryClient.cancelQueries({ queryKey });
      const previousAssignees =
        queryClient.getQueryData<Assignee[]>(queryKey) ?? getCache<Assignee[]>(cacheKey) ?? [];
      const tempId = createOptimisticId('assignee');
      const nowIso = new Date().toISOString();

      const optimisticAssignee: Assignee = {
        id: tempId,
        name: newAssigneeData.name,
        designation: newAssigneeData.designation || '',
        profileImageUrl: newAssigneeData.profileImageUrl || undefined,
        createdBy: userId || '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextAssignees = [...previousAssignees, optimisticAssignee];
      queryClient.setQueryData<Assignee[]>(queryKey, nextAssignees);
      if (userId) setCache(cacheKey, nextAssignees);

      return { tempId };
    },
    onSuccess: (newAssignee, _vars, context) => {
      const current =
        queryClient.getQueryData<Assignee[]>(queryKey) ?? getCache<Assignee[]>(cacheKey) ?? [];
      const updated = context?.tempId
        ? reconcileOptimisticItem(current, context.tempId, newAssignee)
        : [...current, newAssignee];
      queryClient.setQueryData<Assignee[]>(queryKey, updated);
      if (userId) setCache(cacheKey, updated);
      return newAssignee;
    },
    onError: (error, _vars, context) => {
      if (context?.tempId) {
        const updated = removeOptimisticItem(queryClient.getQueryData<Assignee[]>(queryKey), context.tempId);
        queryClient.setQueryData<Assignee[]>(queryKey, updated);
        if (userId) setCache(cacheKey, updated);
      }
      console.error("Error creating assignee:", error);
    },
  });
}