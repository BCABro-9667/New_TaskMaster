import { createTask, updateTask, deleteTask, createAssignee, updateAssignee, deleteAssignee } from './tasks';

const SYNC_QUEUE_KEY = 'taskmaster_offline_sync_queue';

interface SyncItem {
  id: string;
  type: 'create-task' | 'update-task' | 'delete-task' | 'create-assignee' | 'update-assignee' | 'delete-assignee';
  payload: any;
  userId: string;
}

function readQueue(): SyncItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SYNC_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: SyncItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(items));
  } catch (err) {
    console.warn('Failed to persist offline sync queue:', err);
  }
}

export async function queueSyncAction(item: Omit<SyncItem, 'id'>): Promise<void> {
  const queue = readQueue();
  queue.push({ ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` });
  writeQueue(queue);

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'SyncManager' in window) {
    try {
      const registration = await navigator.serviceWorker.ready;
      await (registration as any).sync.register('sync-offline-changes');
    } catch {
      syncOfflineChanges();
    }
  } else {
    syncOfflineChanges();
  }
}

export async function syncOfflineChanges(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }

  const itemsToSync = readQueue();
  if (itemsToSync.length === 0) {
    return;
  }

  const remaining: SyncItem[] = [];
  for (const item of itemsToSync) {
    try {
      let success = false;
      switch (item.type) {
        case 'create-task':
          await createTask(item.userId, item.payload);
          success = true;
          break;
        case 'update-task':
          await updateTask(item.userId, item.payload.id, item.payload.updates);
          success = true;
          break;
        case 'delete-task':
          await deleteTask(item.userId, item.payload.taskId);
          success = true;
          break;
        case 'create-assignee':
          await createAssignee(item.userId, { name: item.payload.name, designation: item.payload.designation });
          success = true;
          break;
        case 'update-assignee':
          await updateAssignee(item.userId, item.payload.id, item.payload.updates);
          success = true;
          break;
        case 'delete-assignee':
          await deleteAssignee(item.userId, item.payload.assigneeId);
          success = true;
          break;
      }

      if (!success) {
        remaining.push(item);
      }
    } catch (error) {
      console.error(`Failed to sync item ${item.id}:`, error);
      remaining.push(item);
    }
  }

  writeQueue(remaining);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('datachanged'));
  }
}
