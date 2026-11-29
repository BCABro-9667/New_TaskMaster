import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import type { Assignee, Note, NoteCategory, Task, Url, UrlCategory, User } from '@/types';

export interface MockUserRecord extends User {
  passwordHash: string;
  pinHash?: string;
}

export interface MockTaskRecord extends Omit<Task, 'assignedTo'> {
  assignedTo?: string; // Assignee ID
}

interface MockStore {
  users: MockUserRecord[];
  assignees: Assignee[];
  tasks: MockTaskRecord[];
  notes: Note[];
  noteCategories: NoteCategory[];
  urls: Url[];
  urlCategories: UrlCategory[];
}

declare global {
  // eslint-disable-next-line no-var
  var __taskmasterMockStore: MockStore | undefined;
}

export function generateObjectId(): string {
  return new mongoose.Types.ObjectId().toString();
}

function createInitialStore(): MockStore {
  const now = new Date().toISOString();
  const demoUserId = '650000000000000000000001';
  const demoAssignee1Id = '650000000000000000000101';
  const demoAssignee2Id = '650000000000000000000102';
  const demoCatId = '650000000000000000000201';

  const passwordHash = bcrypt.hashSync('password123', 10);

  return {
    users: [
      {
        id: demoUserId,
        email: 'demo@taskmaster.app',
        name: 'Demo User',
        profileImageUrl: '',
        backgroundImageUrl: '',
        hasPin: false,
        passwordHash,
      },
    ],
    assignees: [
      {
        id: demoAssignee1Id,
        name: 'Alex Morgan',
        designation: 'Product Designer',
        profileImageUrl: '',
        createdAt: now,
        updatedAt: now,
        createdBy: demoUserId,
      },
      {
        id: demoAssignee2Id,
        name: 'Sam Rivera',
        designation: 'Full-Stack Developer',
        profileImageUrl: '',
        createdAt: now,
        updatedAt: now,
        createdBy: demoUserId,
      },
    ],
    tasks: [
      {
        id: '650000000000000000000301',
        title: 'Review Q4 product roadmap and prioritize sprint tasks',
        description: '',
        assignedTo: demoAssignee1Id,
        deadline: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
        status: 'todo',
        createdAt: now,
        updatedAt: now,
        createdBy: demoUserId,
      },
      {
        id: '650000000000000000000302',
        title: 'Set up automated deployment pipeline',
        description: '',
        assignedTo: demoAssignee2Id,
        deadline: new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
        status: 'inprogress',
        createdAt: now,
        updatedAt: now,
        createdBy: demoUserId,
      },
      {
        id: '650000000000000000000303',
        title: 'Finalize onboarding checklist',
        description: '',
        assignedTo: demoAssignee1Id,
        deadline: new Date().toISOString().split('T')[0],
        status: 'done',
        createdAt: now,
        updatedAt: now,
        createdBy: demoUserId,
      },
    ],
    notes: [
      {
        id: '650000000000000000000401',
        title: 'Welcome to TaskMaster Notes',
        description: '<p>Capture meeting notes, project ideas, and secure private notes with a 4-digit PIN in Profile Settings.</p>',
        categoryId: 'uncategorized',
        isLocked: false,
        createdAt: now,
        updatedAt: now,
        createdBy: demoUserId,
      },
    ],
    noteCategories: [],
    urlCategories: [
      {
        id: demoCatId,
        name: 'Work Resources',
        createdAt: now,
        createdBy: demoUserId,
      },
    ],
    urls: [
      {
        id: '650000000000000000000501',
        title: 'Next.js Documentation',
        url: 'https://nextjs.org/docs',
        categoryId: demoCatId,
        createdAt: now,
        updatedAt: now,
        createdBy: demoUserId,
      },
    ],
  };
}

export function getMockStore(): MockStore {
  if (!global.__taskmasterMockStore) {
    global.__taskmasterMockStore = createInitialStore();
  }
  return global.__taskmasterMockStore;
}

export function toPublicUser(record: MockUserRecord): User {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    profileImageUrl: record.profileImageUrl || '',
    backgroundImageUrl: record.backgroundImageUrl || '',
    hasPin: !!record.pinHash,
  };
}
