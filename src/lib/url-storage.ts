'use server';

import type { Url, UrlCategory } from '@/types';
import dbConnect from './db';
import UrlModel from '@/models/Url';
import UrlCategoryModel from '@/models/UrlCategory';
import mongoose from 'mongoose';
import { getMockStore, generateObjectId } from './mock-store';

function processLean<T extends { _id: any }>(doc: T | null): (Omit<T, '_id'> & { id: string }) | null {
  if (!doc) return null;
  const { _id, __v, ...rest } = doc as any;
  const result: any = { id: _id.toString(), ...rest };

  if (result.createdAt instanceof Date) {
    result.createdAt = result.createdAt.toISOString();
  }
  if (result.updatedAt instanceof Date) {
    result.updatedAt = result.updatedAt.toISOString();
  }
  if (result.createdBy) {
    result.createdBy = result.createdBy.toString();
  }

  return result as Omit<T, '_id'> & { id: string };
}

function processLeanArray<T extends { _id: any }>(docs: T[]): (Omit<T, '_id'> & { id: string })[] {
  return docs.map((doc) => processLean(doc)!);
}

// --- URL Functions ---

export async function getUrls(userId: string): Promise<Url[]> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    console.error('Invalid or missing userId for getUrls');
    return [];
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    return store.urls
      .filter((u) => u.createdBy === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((u) => ({ ...u }));
  }

  const urlDocs = await UrlModel.find({ createdBy: new mongoose.Types.ObjectId(userId) })
    .sort({ createdAt: -1 })
    .lean();

  return processLeanArray(urlDocs) as unknown as Url[];
}

export async function createUrl(userId: string, urlData: Pick<Url, 'title' | 'url' | 'categoryId'>): Promise<Url> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error('User ID is invalid or missing for URL creation.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const now = new Date().toISOString();
    const newUrl: Url = {
      id: generateObjectId(),
      title: urlData.title,
      url: urlData.url,
      categoryId: urlData.categoryId || 'uncategorized',
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    };
    store.urls.unshift(newUrl);
    return { ...newUrl };
  }

  const newUrlDoc = new UrlModel({
    ...urlData,
    createdBy: new mongoose.Types.ObjectId(userId),
  });
  await newUrlDoc.save();

  const createdUrl = await UrlModel.findById(newUrlDoc._id).lean();
  if (!createdUrl) {
    throw new Error('Failed to retrieve newly created URL.');
  }

  return processLean(createdUrl) as unknown as Url;
}

type UrlUpdatePayload = Partial<Pick<Url, 'title' | 'url' | 'categoryId'>>;

export async function updateUrl(userId: string, urlId: string, updates: UrlUpdatePayload): Promise<Url | null> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(urlId)) {
    return null;
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.urls.findIndex((u) => u.id === urlId && u.createdBy === userId);
    if (idx === -1) return null;
    store.urls[idx] = {
      ...store.urls[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    return { ...store.urls[idx] };
  }

  const updatedUrlDoc = await UrlModel.findOneAndUpdate(
    { _id: urlId, createdBy: new mongoose.Types.ObjectId(userId) },
    { $set: updates },
    { new: true }
  ).lean();

  return processLean(updatedUrlDoc) as unknown as Url | null;
}

export async function deleteUrl(userId: string, urlId: string): Promise<{ deletedUrlId: string }> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(urlId)) {
    throw new Error('Invalid ID provided for deletion.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.urls.findIndex((u) => u.id === urlId && u.createdBy === userId);
    if (idx === -1) {
      throw new Error("URL not found, or you don't have permission to delete it.");
    }
    store.urls.splice(idx, 1);
    return { deletedUrlId: urlId };
  }

  const result = await UrlModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(urlId),
    createdBy: new mongoose.Types.ObjectId(userId),
  }).lean();

  if (!result) {
    throw new Error("URL not found, or you don't have permission to delete it.");
  }
  return { deletedUrlId: urlId };
}

// --- Category Functions ---

export async function getUrlCategories(userId: string): Promise<UrlCategory[]> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    console.error('Invalid or missing userId for getUrlCategories');
    return [];
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    return store.urlCategories
      .filter((c) => c.createdBy === userId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .map((c) => ({ ...c }));
  }

  const categoryDocs = await UrlCategoryModel.find({ createdBy: new mongoose.Types.ObjectId(userId) })
    .sort({ createdAt: 'asc' })
    .lean();

  return processLeanArray(categoryDocs) as unknown as UrlCategory[];
}

export async function createUrlCategory(userId: string, categoryData: Pick<UrlCategory, 'name'>): Promise<UrlCategory> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error('User ID is invalid or missing for category creation.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const newCategory: UrlCategory = {
      id: generateObjectId(),
      name: categoryData.name,
      createdBy: userId,
      createdAt: new Date().toISOString(),
    };
    store.urlCategories.push(newCategory);
    return { ...newCategory };
  }

  const newCategoryDoc = new UrlCategoryModel({
    ...categoryData,
    createdBy: new mongoose.Types.ObjectId(userId),
  });
  await newCategoryDoc.save();

  const createdCategory = await UrlCategoryModel.findById(newCategoryDoc._id).lean();
  if (!createdCategory) {
    throw new Error('Failed to retrieve newly created category.');
  }

  return processLean(createdCategory) as unknown as UrlCategory;
}

export async function updateUrlCategory(
  userId: string,
  categoryId: string,
  updates: Pick<UrlCategory, 'name'>
): Promise<UrlCategory | null> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(categoryId)) {
    return null;
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.urlCategories.findIndex((c) => c.id === categoryId && c.createdBy === userId);
    if (idx === -1) return null;
    store.urlCategories[idx] = {
      ...store.urlCategories[idx],
      ...updates,
    };
    return { ...store.urlCategories[idx] };
  }

  const updatedCategoryDoc = await UrlCategoryModel.findOneAndUpdate(
    { _id: categoryId, createdBy: new mongoose.Types.ObjectId(userId) },
    { $set: updates },
    { new: true }
  ).lean();

  return processLean(updatedCategoryDoc) as unknown as UrlCategory | null;
}

export async function deleteUrlCategory(userId: string, categoryId: string): Promise<{ deletedCategoryId: string }> {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(categoryId)) {
    throw new Error('Invalid ID provided for deletion.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const idx = store.urlCategories.findIndex((c) => c.id === categoryId && c.createdBy === userId);
    if (idx === -1) {
      throw new Error("Category not found, or you don't have permission to delete it.");
    }
    store.urlCategories.splice(idx, 1);
    store.urls = store.urls.map((u) =>
      u.createdBy === userId && u.categoryId === categoryId ? { ...u, categoryId: 'uncategorized' } : u
    );
    return { deletedCategoryId: categoryId };
  }

  const result = await UrlCategoryModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(categoryId),
    createdBy: new mongoose.Types.ObjectId(userId),
  }).lean();

  if (!result) {
    throw new Error("Category not found, or you don't have permission to delete it.");
  }

  await UrlModel.updateMany(
    { createdBy: new mongoose.Types.ObjectId(userId), categoryId: categoryId },
    { $set: { categoryId: 'uncategorized' } }
  );

  return { deletedCategoryId: categoryId };
}
