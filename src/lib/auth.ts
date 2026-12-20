import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { createAuthMiddleware, APIError } from "better-auth/api";

import { db, mongoClient } from "./mongodb.js";
import { env } from "../config/env.js";

export const auth = betterAuth({
  appName: "FixMate",

  baseURL: env.BETTER_AUTH_URL,

  basePath: "/api/auth",

  secret: env.BETTER_AUTH_SECRET,

  database: mongodbAdapter(db, {
    client: mongoClient,
  }),

  trustedOrigins: [env.CLIENT_URL],

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
    maxPasswordLength: 128,
    requireEmailVerification: false,
    autoSignIn: true,
  },

  user: {
    modelName: "users",

    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "customer",
        input: true,
      },

      phone: {
        type: "string",
        required: false,
        defaultValue: "",
        input: false,
      },

      area: {
        type: "string",
        required: false,
        defaultValue: "",
        input: false,
      },

      bio: {
        type: "string",
        required: false,
        defaultValue: "",
        input: false,
      },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email") {
        const password = ctx.body?.password;

        if (
          typeof password !== "string" ||
          password.length < 6 ||
          !/[A-Z]/.test(password) ||
          !/[a-z]/.test(password)
        ) {
          throw new APIError("BAD_REQUEST", {
            message:
              "Password must contain at least 6 characters, one uppercase and one lowercase letter.",
          });
        }

        const role =
          ctx.body?.role === "technician"
            ? "technician"
            : "customer";

        return {
          context: {
            ...ctx,
            body: {
              ...ctx.body,
              role,
            },
          },
        };
      }

      if (
        ctx.path === "/update-user" &&
        ctx.body &&
        Object.prototype.hasOwnProperty.call(ctx.body, "role")
      ) {
        throw new APIError("FORBIDDEN", {
          message: "You cannot change your own role.",
        });
      }
    }),
  },
});

export type AuthSession = typeof auth.$Infer.Session;
