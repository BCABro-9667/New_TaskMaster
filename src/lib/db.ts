import mongoose from 'mongoose';

mongoose.set('bufferCommands', false);

const MONGO_URI = process.env.MONGO_URI;

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose | null> | null;
  warned?: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var mongoose: MongooseCache;
}

let cached = global.mongoose;

if (!cached) {
  cached = global.mongoose = { conn: null, promise: null, warned: false };
}

async function dbConnect(): Promise<typeof mongoose | null> {
  if (!MONGO_URI) {
    if (!cached.warned) {
      console.warn('[AI Studio] MONGO_URI is not set — using in-memory mock database');
      cached.warned = true;
    }
    return null;
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      serverSelectionTimeoutMS: 3000,
    };

    cached.promise = mongoose
      .connect(MONGO_URI, opts)
      .then((mongooseInstance) => mongooseInstance)
      .catch((err) => {
        console.warn('[AI Studio] MongoDB not connected — using in-memory mock database:', err?.message || err);
        return null;
      });
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    return null;
  }

  if (!cached.conn) {
    cached.promise = null;
  }

  return cached.conn;
}

export default dbConnect;
