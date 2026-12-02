import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { env } from "./env.js";

let replSet: MongoMemoryReplSet | null = null;
let connected = false;

export async function connectDatabase(): Promise<typeof mongoose> {
  if (connected && mongoose.connection.readyState === 1) {
    return mongoose;
  }

  let uri = env.MONGODB_URI;
  if (!uri && env.USE_IN_MEMORY_MONGO) {
    if (!replSet) {
      console.log("[DB] No MONGODB_URI provided — starting local MongoMemoryReplSet for ACID transactions...");
      replSet = await MongoMemoryReplSet.create({
        binary: { version: process.env.MONGOMS_VERSION || "4.4.29" },
        replSet: { count: 1, storageEngine: "wiredTiger" },
      });
    }
    uri = replSet.getUri("sehatstock");
  }

  if (!uri) {
    throw new Error("MONGODB_URI is required when USE_IN_MEMORY_MONGO is false.");
  }

  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
  connected = true;
  console.log(`[DB] Connected to MongoDB (${uri.includes("127.0.0.1") ? "Local Replica Set" : "Configured Cluster"})`);
  return mongoose;
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
  connected = false;
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
