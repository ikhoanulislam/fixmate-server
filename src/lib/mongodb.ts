import { MongoClient, ServerApiVersion } from "mongodb";
import { env } from "../config/env.js";

export const mongoClient = new MongoClient(env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
  serverSelectionTimeoutMS: 10000,
});

export const db = mongoClient.db(env.MONGODB_DB_NAME);

export async function connectDatabase(): Promise<void> {
  await mongoClient.connect();
  await db.command({ ping: 1 });

  console.log("MongoDB connected successfully");
  console.log(`Database: ${env.MONGODB_DB_NAME}`);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoClient.close();
}
