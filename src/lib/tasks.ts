'use server';
import type { Task, Assignee } from '@/types';
import dbConnect from './db';
import TaskModel, { type ITaskDocument } from '@/models/Task';
import AssigneeModel from '@/models/Assignee';
import mongoose from 'mongoose';
import { broadcastDataChange } from './socket-client';
import { getMockStore, generateObjectId, type MockTaskRecord } from './mock-store';

function toPlainObject<T>(doc: any): T {
  if (!doc) {
    return doc;
  }
  if (Array.isArray(doc)) {
    return doc.map((item) => (item.toObject ? item.toObject() : item)) as T;
  }
  return (doc.toObject ? doc.toObject() : doc) as T;
}

function leanToPlain<T extends { _id: mongoose.Types.ObjectId }>(doc: T | null): (Omit<T, '_id'> & { id: string }) | null {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  const plainDoc: any = { id: _id.toString(), ...rest };

  if (plainDoc.createdBy && typeof plainDoc.createdBy !== 'string') {
    plainDoc.createdBy = plainDoc.createdBy.toString();
  }
  if (plainDoc.createdAt instanceof Date) {
    plainDoc.createdAt = plainDoc.createdAt.toISOString();
  }
  if (plainDoc.updatedAt instanceof Date) {
    plainDoc.updatedAt = plainDoc.updatedAt.toISOString();
  }
  delete plainDoc.__v;

  return plainDoc as Omit<T, '_id'> & { id: string };
}

function leanArrayToPlain<T extends { _id: mongoose.Types.ObjectId }>(docs: T[]): (Omit<T, '_id'> & { id: string })[] {
  return docs.map((doc) => leanToPlain(doc)!);
}

function processLeanTask(task: any): Task {
  const plainTask = {
    ...task,
    id: task._id.toString(),
    createdBy: task.createdBy && typeof task.createdBy !== 'string' ? task.createdBy.toString() : task.createdBy,
    createdAt: task.createdAt instanceof Date ? task.createdAt.toISOString() : task.createdAt,
    updatedAt: task.updatedAt instanceof Date ? task.updatedAt.toISOString() : task.updatedAt,
    assignedTo: task.assignedTo
      ? {
          ...task.assignedTo,
          id: task.assignedTo._id.toString(),
          createdBy:
            task.assignedTo.createdBy && typeof task.assignedTo.createdBy !== 'string'
              ? task.assignedTo.createdBy.toString()
              : task.assignedTo.createdBy,
          createdAt: task.assignedTo.createdAt instanceof Date ? task.assignedTo.createdAt.toISOString() : task.assignedTo.createdAt,
          updatedAt: task.assignedTo.updatedAt instanceof Date ? task.assignedTo.updatedAt.toISOString() : task.assignedTo.updatedAt,
          _id: undefined,
          __v: undefined,
        }
      : undefined,
    _id: undefined,
    __v: undefined,
  };
  delete plainTask._id;
  delete plainTask.__v;
  if (plainTask.assignedTo) {
    delete plainTask.assignedTo._id;
    delete plainTask.assignedTo.__v;
  }
  return plainTask as Task;
}

function hydrateMockTask(task: MockTaskRecord, assignees: Assignee[]): Task {
  const assignee = task.assignedTo ? assignees.find((a) => a.id === task.assignedTo) : undefined;
  return {
    ...task,
    assignedTo: assignee ? { ...assignee } : undefined,
  };
}

export async function getTasks(userId: string): Promise<Task[]> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    console.error('Invalid or missing userId for getTasks');
    return [];
  }
  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    return store.tasks
      .filter((t) => t.createdBy === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((t) => hydrateMockTask(t, store.assignees));
  }

  const taskDocs = await TaskModel.find({ createdBy: new mongoose.Types.ObjectId(userId) })
    .sort({ createdAt: -1 })
    .populate('assignedTo')
    .lean();

  return taskDocs.map(processLeanTask);
}

export async function getTaskById(userId: string, id: string): Promise<Task | undefined> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(id)) {
    return undefined;
  }
  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const found = store.tasks.find((t) => t.id === id && t.createdBy === userId);
    return found ? hydrateMockTask(found, store.assignees) : undefined;
  }

  const taskDoc = await TaskModel.findOne({ _id: id, createdBy: new mongoose.Types.ObjectId(userId) })
    .populate('assignedTo')
    .lean();
  if (!taskDoc) return undefined;
  return processLeanTask(taskDoc);
}

export async function createTask(
  userId: string,
  taskData: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'assignedTo' | 'createdBy'> & { assignedTo?: string }
): Promise<Task> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error('User ID is invalid or missing for task creation.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const now = new Date().toISOString();
    const newTask: MockTaskRecord = {
      id: generateObjectId(),
      title: taskData.title,
      description: taskData.description || '',
      deadline: taskData.deadline,
      status: taskData.status || 'todo',
      isPinned: taskData.isPinned ?? false,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
      assignedTo: taskData.assignedTo && mongoose.Types.ObjectId.isValid(taskData.assignedTo) ? taskData.assignedTo : undefined,
    };
    store.tasks.unshift(newTask);
    await broadcastDataChange(`user_${userId}`);
    return hydrateMockTask(newTask, store.assignees);
  }

  const newTaskData: Partial<ITaskDocument> = {
    title: taskData.title,
    description: taskData.description || '',
    deadline: taskData.deadline,
    status: taskData.status || 'todo',
    isPinned: taskData.isPinned ?? false,
    createdBy: new mongoose.Types.ObjectId(userId),
  };
  if (taskData.assignedTo && mongoose.Types.ObjectId.isValid(taskData.assignedTo)) {
    newTaskData.assignedTo = new mongoose.Types.ObjectId(taskData.assignedTo);
  } else {
    newTaskData.assignedTo = undefined;
  }

  const newTaskDoc = new TaskModel(newTaskData);
  await newTaskDoc.save();

  const createdTask = await getTaskById(userId, newTaskDoc._id.toString());
  if (!createdTask) {
    throw new Error('Failed to retrieve newly created task.');
  }

  await broadcastDataChange(`user_${userId}`);

  return createdTask;
}

export async function updateTask(
  userId: string,
  id: string,
  updates: Partial<Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'assignedTo' | 'createdBy'>> & { assignedTo?: string | null }
): Promise<Task | null> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.tasks.findIndex((t) => t.id === id && t.createdBy === userId);
    if (idx === -1) return null;

    const current = store.tasks[idx];
    const updated: MockTaskRecord = {
      ...current,
      ...updates,
      assignedTo: current.assignedTo,
      updatedAt: new Date().toISOString(),
    };

    if ('assignedTo' in updates) {
      if (updates.assignedTo === null || updates.assignedTo === 'unassigned' || updates.assignedTo === '') {
        updated.assignedTo = undefined;
      } else if (updates.assignedTo && mongoose.Types.ObjectId.isValid(updates.assignedTo)) {
        updated.assignedTo = updates.assignedTo;
      }
    }

    store.tasks[idx] = updated;
    await broadcastDataChange(`user_${userId}`);
    return hydrateMockTask(updated, store.assignees);
  }

  const taskExists = await TaskModel.findOne({ _id: id, createdBy: new mongoose.Types.ObjectId(userId) }).select('_id').lean();
  if (!taskExists) {
    return null;
  }

  const updatePayload: any = { ...updates };
  if ('assignedTo' in updates) {
    if (updates.assignedTo === null || updates.assignedTo === 'unassigned' || updates.assignedTo === '') {
      updatePayload.assignedTo = undefined;
    } else if (updates.assignedTo && mongoose.Types.ObjectId.isValid(updates.assignedTo)) {
      updatePayload.assignedTo = new mongoose.Types.ObjectId(updates.assignedTo);
    }
  }

  const updatedTaskDoc = await TaskModel.findOneAndUpdate(
    { _id: id, createdBy: new mongoose.Types.ObjectId(userId) },
    { $set: updatePayload },
    { new: true }
  )
    .populate('assignedTo')
    .lean();

  if (updatedTaskDoc) {
    await broadcastDataChange(`user_${userId}`);
  }

  return updatedTaskDoc ? processLeanTask(updatedTaskDoc) : null;
}

export async function deleteTask(userId: string, id: string): Promise<{ deletedTaskId: string }> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error('Invalid user ID provided for deletion.');
  }
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    throw new Error('Invalid task ID provided for deletion.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.tasks.findIndex((t) => t.id === id && t.createdBy === userId);
    if (idx === -1) {
      throw new Error("Task not found, or you don't have permission to delete it.");
    }
    store.tasks.splice(idx, 1);
    await broadcastDataChange(`user_${userId}`);
    return { deletedTaskId: id };
  }

  const result = await TaskModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(id),
    createdBy: new mongoose.Types.ObjectId(userId),
  }).lean();

  if (!result) {
    throw new Error("Task not found, or you don't have permission to delete it.");
  }

  await broadcastDataChange(`user_${userId}`);
  return { deletedTaskId: id };
}

export async function deleteCompletedTasks(userId: string): Promise<{ deletedCount: number }> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error('Invalid user ID provided for deletion.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const before = store.tasks.length;
    store.tasks = store.tasks.filter((t) => !(t.createdBy === userId && t.status === 'done'));
    const deletedCount = before - store.tasks.length;
    if (deletedCount > 0) {
      await broadcastDataChange(`user_${userId}`);
    }
    return { deletedCount };
  }

  const result = await TaskModel.deleteMany({
    createdBy: new mongoose.Types.ObjectId(userId),
    status: 'done',
  });

  if (result.deletedCount > 0) {
    await broadcastDataChange(`user_${userId}`);
  }
  return { deletedCount: result.deletedCount };
}

export async function getAssignees(userId: string): Promise<Assignee[]> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    console.error('Invalid or missing userId for getAssignees');
    return [];
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    return store.assignees
      .filter((a) => a.createdBy === userId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((a) => ({ ...a }));
  }

  const assigneeDocs = await AssigneeModel.find({ createdBy: new mongoose.Types.ObjectId(userId) })
    .sort({ name: 1 })
    .lean();

  return leanArrayToPlain(assigneeDocs) as unknown as Assignee[];
}

export async function getAssigneeById(userId: string, assigneeId: string): Promise<Assignee | null> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(assigneeId)) {
    return null;
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const found = store.assignees.find((a) => a.id === assigneeId && a.createdBy === userId);
    return found ? { ...found } : null;
  }

  const assigneeDoc = await AssigneeModel.findOne({ _id: assigneeId, createdBy: new mongoose.Types.ObjectId(userId) }).lean();
  return leanToPlain(assigneeDoc) as unknown as Assignee | null;
}

interface CreateAssigneePayload {
  name: string;
  designation?: string;
  profileImageUrl?: string;
}

export async function createAssignee(userId: string, payload: CreateAssigneePayload): Promise<Assignee> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error('User ID is invalid or missing for assignee creation.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const now = new Date().toISOString();
    const newAssignee: Assignee = {
      id: generateObjectId(),
      name: payload.name,
      designation: payload.designation,
      profileImageUrl: payload.profileImageUrl || '',
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    };
    store.assignees.push(newAssignee);
    await broadcastDataChange(`user_${userId}`);
    return { ...newAssignee };
  }

  const newAssigneeDoc = new AssigneeModel({
    ...payload,
    createdBy: new mongoose.Types.ObjectId(userId),
  });
  const saved = await newAssigneeDoc.save();
  await broadcastDataChange(`user_${userId}`);
  return JSON.parse(JSON.stringify(saved.toObject())) as Assignee;
}

export async function updateAssignee(
  userId: string,
  assigneeId: string,
  updates: { name?: string; designation?: string; profileImageUrl?: string }
): Promise<Assignee | null> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(assigneeId)) {
    return null;
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.assignees.findIndex((a) => a.id === assigneeId && a.createdBy === userId);
    if (idx === -1) return null;
    store.assignees[idx] = {
      ...store.assignees[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    await broadcastDataChange(`user_${userId}`);
    return { ...store.assignees[idx] };
  }

  const assigneeDoc = await AssigneeModel.findOneAndUpdate(
    { _id: assigneeId, createdBy: new mongoose.Types.ObjectId(userId) },
    updates,
    { new: true }
  ).lean();

  if (assigneeDoc) {
    await broadcastDataChange(`user_${userId}`);
  }
  return leanToPlain(assigneeDoc) as unknown as Assignee | null;
}

export async function deleteAssignee(userId: string, assigneeId: string): Promise<boolean> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(assigneeId)) {
    return false;
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.assignees.findIndex((a) => a.id === assigneeId && a.createdBy === userId);
    if (idx === -1) return false;
    store.assignees.splice(idx, 1);
    store.tasks = store.tasks.map((t) =>
      t.createdBy === userId && t.assignedTo === assigneeId ? { ...t, assignedTo: undefined } : t
    );
    await broadcastDataChange(`user_${userId}`);
    return true;
  }

  const result = await AssigneeModel.findOneAndDelete({ _id: assigneeId, createdBy: new mongoose.Types.ObjectId(userId) });
  if (result) {
    await TaskModel.updateMany(
      { assignedTo: new mongoose.Types.ObjectId(assigneeId), createdBy: new mongoose.Types.ObjectId(userId) },
      { $unset: { assignedTo: '' } }
    );
    await broadcastDataChange(`user_${userId}`);
    return true;
  }
  return false;
}
