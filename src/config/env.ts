import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().max(65535).default(5000),

  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  CLIENT_URL: z.string().url().default("http://localhost:3000"),

  MONGODB_URI: z.string().min(1),

  MONGODB_DB_NAME: z.string().min(1).default("fixmate_a9"),

  BETTER_AUTH_SECRET: z.string().min(32),

  BETTER_AUTH_URL: z.string().url(),

  JWT_SECRET: z.string().min(32),
  IMGBB_API_KEY: z.string().min(1),
});

export const env = envSchema.parse(process.env);


