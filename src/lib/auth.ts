'use server';
import type { User } from '@/types';
import dbConnect from './db';
import UserModel from '@/models/User';
import bcrypt from 'bcryptjs';
import { getMockStore, generateObjectId, toPublicUser } from './mock-store';

export async function login(email: string, password?: string): Promise<User | null> {
  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const user = store.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (user && password) {
      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (isMatch) {
        return toPublicUser(user);
      }
    }
    return null;
  }

  const userDoc = await UserModel.findOne({ email: email.toLowerCase() });

  if (userDoc && password) {
    const isMatch = await userDoc.comparePassword(password, 'password');
    if (isMatch) {
      const plainUser = userDoc.toObject();
      plainUser.hasPin = !!userDoc.pin;
      return plainUser as User;
    }
  }
  return null;
}

export async function register(name: string, email: string, password?: string): Promise<User | null> {
  if (!password) {
    throw new Error('Password is required for registration.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const normalizedEmail = email.toLowerCase();
    const existing = store.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (existing) {
      throw new Error('User with this email already exists.');
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const newUser = {
      id: generateObjectId(),
      name,
      email: normalizedEmail,
      profileImageUrl: '',
      backgroundImageUrl: '',
      hasPin: false,
      passwordHash,
    };
    store.users.push(newUser);
    return toPublicUser(newUser);
  }

  const existingUser = await UserModel.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw new Error('User with this email already exists.');
  }

  const newUserDoc = new UserModel({
    name,
    email: email.toLowerCase(),
    password,
  });

  await newUserDoc.save();

  const plainUser = newUserDoc.toObject();
  plainUser.hasPin = !!newUserDoc.pin;
  return plainUser as User;
}

interface UpdatePayload extends Partial<Omit<User, 'id' | 'email'>> {
  pin?: string;
  currentPin?: string;
  newPassword?: string;
  currentPassword?: string;
}

export async function updateCurrentUser(userId: string, updates: UpdatePayload): Promise<User | null> {
  if (!userId) {
    throw new Error('User ID is required for updating profile.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const user = store.users.find((u) => u.id === userId);
    if (!user) {
      throw new Error('User not found in database.');
    }

    if (updates.newPassword) {
      if (!updates.currentPassword) {
        throw new Error('Your current password is required to set a new one.');
      }
      const isPasswordMatch = await bcrypt.compare(updates.currentPassword, user.passwordHash);
      if (!isPasswordMatch) {
        throw new Error('The current password you entered is incorrect.');
      }
      user.passwordHash = await bcrypt.hash(updates.newPassword, 10);
    }

    if (updates.pin) {
      if (user.pinHash) {
        if (!updates.currentPin) {
          throw new Error('Your current PIN is required to set a new one.');
        }
        const isPinMatch = await bcrypt.compare(updates.currentPin, user.pinHash);
        if (!isPinMatch) {
          throw new Error('The current PIN you entered is incorrect.');
        }
      }
      user.pinHash = await bcrypt.hash(updates.pin, 10);
      user.hasPin = true;
    }

    if (updates.name !== undefined) user.name = updates.name;
    if (updates.profileImageUrl !== undefined) user.profileImageUrl = updates.profileImageUrl;
    if (updates.backgroundImageUrl !== undefined) user.backgroundImageUrl = updates.backgroundImageUrl;

    return toPublicUser(user);
  }

  const userDoc = await UserModel.findById(userId);

  if (!userDoc) {
    throw new Error('User not found in database.');
  }

  if (updates.newPassword) {
    if (!updates.currentPassword) {
      throw new Error('Your current password is required to set a new one.');
    }
    const isPasswordMatch = await userDoc.comparePassword(updates.currentPassword, 'password');
    if (!isPasswordMatch) {
      throw new Error('The current password you entered is incorrect.');
    }
    userDoc.password = updates.newPassword;
  }

  if (updates.pin) {
    if (userDoc.pin) {
      if (!updates.currentPin) {
        throw new Error('Your current PIN is required to set a new one.');
      }
      const isPinMatch = await userDoc.comparePassword(updates.currentPin, 'pin');
      if (!isPinMatch) {
        throw new Error('The current PIN you entered is incorrect.');
      }
    }
    userDoc.pin = updates.pin;
  }

  if (updates.name !== undefined) userDoc.name = updates.name;
  if (updates.profileImageUrl !== undefined) userDoc.profileImageUrl = updates.profileImageUrl;
  if (updates.backgroundImageUrl !== undefined) userDoc.backgroundImageUrl = updates.backgroundImageUrl;

  await userDoc.save();

  const plainUser = userDoc.toObject();
  plainUser.hasPin = !!userDoc.pin;
  return plainUser as User;
}

export async function verifyPin(userId: string, pin: string): Promise<boolean> {
  if (!userId) {
    throw new Error('User not identified.');
  }

  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const user = store.users.find((u) => u.id === userId);
    if (!user || !user.pinHash) {
      throw new Error('No PIN has been set for this account.');
    }
    return bcrypt.compare(pin, user.pinHash);
  }

  const user = await UserModel.findById(userId).select('+pin');
  if (!user || !user.pin) {
    throw new Error('No PIN has been set for this account.');
  }
  return user.comparePassword(pin, 'pin');
}
