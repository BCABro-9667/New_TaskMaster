'use server';
import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import type { User } from '@/types';
import dbConnect from './db';
import UserModel from '@/models/User';
import bcrypt from 'bcryptjs';
import { getMockStore, generateObjectId, toPublicUser } from './mock-store';

const SERVER_SESSION_COOKIE = 'taskmaster_auth_token';
const SESSION_MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // 400 days

declare global {
  // eslint-disable-next-line no-var
  var __taskmasterRuntimeSessionSecret: string | undefined;
}

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (!global.__taskmasterRuntimeSessionSecret) {
    const seed =
      process.env.MONGODB_URI?.trim() ||
      process.env.GEMINI_API_KEY?.trim() ||
      'taskmaster-persistent-session-secret-v1';
    global.__taskmasterRuntimeSessionSecret = crypto
      .createHash('sha256')
      .update(`taskmaster-session:${seed}`)
      .digest('hex');
  }
  return global.__taskmasterRuntimeSessionSecret;
}

function signSessionPayload(user: User): string {
  const payload = {
    id: user.id,
    email: user.email,
    name: user.name,
    hasPin: Boolean(user.hasPin),
    iat: Date.now(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifySessionToken(token: string): User | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as User;
    if (!decoded?.id || !decoded?.email) return null;
    return {
      id: decoded.id,
      email: decoded.email,
      name: decoded.name,
      hasPin: Boolean(decoded.hasPin),
    };
  } catch {
    return null;
  }
}

async function getServerCookieOptions() {
  const reqHeaders = await headers();
  const forwardedProto = reqHeaders.get('x-forwarded-proto');
  const primaryProto = forwardedProto?.split(',')[0]?.trim().toLowerCase();
  const isHttps = primaryProto === 'https';
  const secFetchSite = reqHeaders.get('sec-fetch-site');
  const isCrossSite = secFetchSite === 'cross-site';

  return {
    httpOnly: true,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: isHttps,
    sameSite: (isHttps && isCrossSite ? 'none' : 'lax') as 'none' | 'lax',
  };
}

async function setServerSessionCookie(user: User): Promise<void> {
  try {
    const cookieStore = await cookies();
    const opts = await getServerCookieOptions();
    cookieStore.set(SERVER_SESSION_COOKIE, signSessionPayload(user), opts);
  } catch {
    // Ignore if called in a context without mutable cookies
  }
}

export async function getServerSessionUser(): Promise<User | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SERVER_SESSION_COOKIE)?.value;
    if (!token) return null;
    const sessionUser = verifySessionToken(token);
    if (!sessionUser) return null;

    const conn = await dbConnect();
    if (!conn) {
      const store = getMockStore();
      const mockUser = store.users.find((u) => u.id === sessionUser.id);
      return mockUser ? toPublicUser(mockUser) : sessionUser;
    }

    const userDoc = await UserModel.findById(sessionUser.id);
    if (!userDoc) return null;
    const plainUser = userDoc.toObject();
    plainUser.hasPin = !!userDoc.pin;
    return plainUser as User;
  } catch {
    return null;
  }
}

export async function refreshServerSession(): Promise<User | null> {
  const user = await getServerSessionUser();
  if (user) {
    await setServerSessionCookie(user);
  }
  return user;
}

export async function logoutServer(): Promise<void> {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(SERVER_SESSION_COOKIE);
    const opts = await getServerCookieOptions();
    cookieStore.set(SERVER_SESSION_COOKIE, '', {
      ...opts,
      maxAge: 0,
      expires: new Date(0),
    });
  } catch {
    // Ignore cookie deletion errors
  }
}

export async function login(email: string, password?: string): Promise<User | null> {
  const conn = await dbConnect();
  if (!conn) {
    const store = getMockStore();
    const user = store.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (user && password) {
      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (isMatch) {
        const publicUser = toPublicUser(user);
        await setServerSessionCookie(publicUser);
        return publicUser;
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
      await setServerSessionCookie(plainUser as User);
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
    const publicUser = toPublicUser(newUser);
    await setServerSessionCookie(publicUser);
    return publicUser;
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
  await setServerSessionCookie(plainUser as User);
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

    const publicUser = toPublicUser(user);
    await setServerSessionCookie(publicUser);
    return publicUser;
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
  await setServerSessionCookie(plainUser as User);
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
