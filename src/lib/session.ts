import type { Request } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { ObjectId } from "mongodb";

import { auth } from "./auth.js";
import { db } from "./mongodb.js";
import { isUserRole } from "./jwt.js";

export async function getActiveIdentity(req: Request) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
    query: {
      disableCookieCache: true,
    },
  });

  if (!session?.user || !session.session) {
    return null;
  }

  if (!ObjectId.isValid(session.user.id)) {
    return null;
  }

  const user = await db.collection("users").findOne(
    {
      _id: new ObjectId(session.user.id),
    },
    {
      projection: {
        name: 1,
        email: 1,
        role: 1,
        image: 1,
      },
    }
  );

  if (!user || !isUserRole(user.role)) {
    return null;
  }

  return {
    id: session.user.id,
    sessionId: session.session.id,
    name: String(user.name),
    email: String(user.email),
    role: user.role,
    image: user.image ?? null,
  };
}

export type ActiveIdentity = NonNullable<
  Awaited<ReturnType<typeof getActiveIdentity>>
>;
