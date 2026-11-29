'use server';

import type { Note, NoteCategory } from '@/types';
import dbConnect from './db';
import NoteModel from '@/models/Note';
import NoteCategoryModel from '@/models/NoteCategory';
import mongoose from 'mongoose';
import { getMockStore, generateObjectId } from './mock-store';

function processLeanNote(note: any): Note {
  const plainNote = {
    ...note,
    id: note._id.toString(),
    categoryId: note.categoryId || 'uncategorized',
    createdAt: note.createdAt instanceof Date ? note.createdAt.toISOString() : note.createdAt,
    updatedAt: note.updatedAt instanceof Date ? note.updatedAt.toISOString() : note.updatedAt,
    createdBy: note.createdBy.toString(),
  };
  delete plainNote._id;
  delete plainNote.__v;
  return plainNote as Note;
}

function processLeanNoteCategory(category: any): NoteCategory {
  const plainCategory = {
    ...category,
    id: category._id.toString(),
    createdAt: category.createdAt instanceof Date ? category.createdAt.toISOString() : category.createdAt,
    createdBy: category.createdBy.toString(),
  };
  delete plainCategory._id;
  delete plainCategory.__v;
  return plainCategory as NoteCategory;
}

export async function getNotes(userId: string): Promise<Note[]> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    console.error('Invalid or missing userId for getNotes');
    return [];
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    return store.notes
      .filter((n) => n.createdBy === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((n) => ({ ...n, categoryId: n.categoryId || 'uncategorized' }));
  }

  const noteDocs = await NoteModel.find({ createdBy: new mongoose.Types.ObjectId(userId) })
    .sort({ updatedAt: -1 })
    .lean();

  return noteDocs.map(processLeanNote);
}

export async function createNote(
  userId: string,
  noteData: Pick<Note, 'title' | 'description'> & { categoryId?: string }
): Promise<Note> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error('User ID is invalid or missing for note creation.');
  }

  const categoryId = noteData.categoryId || 'uncategorized';

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const now = new Date().toISOString();
    const newNote: Note = {
      id: generateObjectId(),
      title: noteData.title,
      description: noteData.description || '',
      categoryId,
      isLocked: false,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    };
    store.notes.unshift(newNote);
    return { ...newNote };
  }

  const newNoteDoc = new NoteModel({
    ...noteData,
    categoryId,
    createdBy: new mongoose.Types.ObjectId(userId),
    isLocked: false,
  });
  await newNoteDoc.save();

  const createdNote = await NoteModel.findById(newNoteDoc._id).lean();
  if (!createdNote) {
    throw new Error('Failed to retrieve newly created note.');
  }

  return processLeanNote(createdNote);
}

type NoteUpdatePayload = Partial<Pick<Note, 'title' | 'description' | 'isLocked' | 'categoryId'>>;

export async function updateNote(userId: string, noteId: string, updates: NoteUpdatePayload): Promise<Note | null> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(noteId)) {
    return null;
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.notes.findIndex((n) => n.id === noteId && n.createdBy === userId);
    if (idx === -1) return null;
    store.notes[idx] = {
      ...store.notes[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    return { ...store.notes[idx] };
  }

  const updatedNoteDoc = await NoteModel.findOneAndUpdate(
    { _id: noteId, createdBy: new mongoose.Types.ObjectId(userId) },
    { $set: updates },
    { new: true }
  ).lean();

  return updatedNoteDoc ? processLeanNote(updatedNoteDoc) : null;
}

export async function deleteNote(userId: string, noteId: string): Promise<{ deletedNoteId: string }> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(noteId)) {
    throw new Error('Invalid ID provided for deletion.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.notes.findIndex((n) => n.id === noteId && n.createdBy === userId);
    if (idx === -1) {
      throw new Error("Note not found, or you don't have permission to delete it.");
    }
    store.notes.splice(idx, 1);
    return { deletedNoteId: noteId };
  }

  const result = await NoteModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(noteId),
    createdBy: new mongoose.Types.ObjectId(userId),
  }).lean();

  if (!result) {
    throw new Error("Note not found, or you don't have permission to delete it.");
  }
  return { deletedNoteId: noteId };
}

// --- Note Category Functions ---

export async function getNoteCategories(userId: string): Promise<NoteCategory[]> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    console.error('Invalid or missing userId for getNoteCategories');
    return [];
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    return store.noteCategories
      .filter((c) => c.createdBy === userId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .map((c) => ({ ...c }));
  }

  const categoryDocs = await NoteCategoryModel.find({ createdBy: new mongoose.Types.ObjectId(userId) })
    .sort({ createdAt: 'asc' })
    .lean();

  return categoryDocs.map(processLeanNoteCategory);
}

export async function createNoteCategory(
  userId: string,
  categoryData: Pick<NoteCategory, 'name'>
): Promise<NoteCategory> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error('User ID is invalid or missing for note category creation.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const newCategory: NoteCategory = {
      id: generateObjectId(),
      name: categoryData.name,
      createdBy: userId,
      createdAt: new Date().toISOString(),
    };
    store.noteCategories.push(newCategory);
    return { ...newCategory };
  }

  const newCategoryDoc = new NoteCategoryModel({
    ...categoryData,
    createdBy: new mongoose.Types.ObjectId(userId),
  });
  await newCategoryDoc.save();

  const createdCategory = await NoteCategoryModel.findById(newCategoryDoc._id).lean();
  if (!createdCategory) {
    throw new Error('Failed to retrieve newly created note category.');
  }

  return processLeanNoteCategory(createdCategory);
}

export async function updateNoteCategory(
  userId: string,
  categoryId: string,
  updates: Pick<NoteCategory, 'name'>
): Promise<NoteCategory | null> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(categoryId)) {
    return null;
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.noteCategories.findIndex((c) => c.id === categoryId && c.createdBy === userId);
    if (idx === -1) return null;
    store.noteCategories[idx] = {
      ...store.noteCategories[idx],
      ...updates,
    };
    return { ...store.noteCategories[idx] };
  }

  const updatedCategoryDoc = await NoteCategoryModel.findOneAndUpdate(
    { _id: categoryId, createdBy: new mongoose.Types.ObjectId(userId) },
    { $set: updates },
    { new: true }
  ).lean();

  return updatedCategoryDoc ? processLeanNoteCategory(updatedCategoryDoc) : null;
}

export async function deleteNoteCategory(userId: string, categoryId: string): Promise<{ deletedCategoryId: string }> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(categoryId)) {
    throw new Error('Invalid ID provided for deletion.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.noteCategories.findIndex((c) => c.id === categoryId && c.createdBy === userId);
    if (idx === -1) {
      throw new Error("Category not found, or you don't have permission to delete it.");
    }
    store.noteCategories.splice(idx, 1);
    store.notes = store.notes.map((n) =>
      n.createdBy === userId && n.categoryId === categoryId ? { ...n, categoryId: 'uncategorized' } : n
    );
    return { deletedCategoryId: categoryId };
  }

  const result = await NoteCategoryModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(categoryId),
    createdBy: new mongoose.Types.ObjectId(userId),
  }).lean();

  if (!result) {
    throw new Error("Category not found, or you don't have permission to delete it.");
  }

  await NoteModel.updateMany(
    { createdBy: new mongoose.Types.ObjectId(userId), categoryId: categoryId },
    { $set: { categoryId: 'uncategorized' } }
  );

  return { deletedCategoryId: categoryId };
}
