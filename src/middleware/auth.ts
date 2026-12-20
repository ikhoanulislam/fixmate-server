import type {
  Request,
  Response,
  NextFunction,
} from "express";

import {
  verifyAccessToken,
  type UserRole,
} from "../lib/jwt.js";

import {
  getActiveIdentity,
  type ActiveIdentity,
} from "../lib/session.js";

export async function verifyToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authorization = req.headers.authorization;

  const match = authorization?.match(
    /^Bearer ([^\s]+)$/i
  );

  if (!match) {
    res.status(401).json({
      success: false,
      message: "Access token required.",
    });
    return;
  }

  let payload;

  try {
    payload = verifyAccessToken(match[1]);
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired access token.",
    });
    return;
  }

  try {
    const identity = await getActiveIdentity(req);

    if (
      !identity ||
      identity.id !== payload.sub ||
      identity.sessionId !== payload.sid ||
      identity.role !== payload.role
    ) {
      res.status(401).json({
        success: false,
        message: "Session expired or access token is outdated.",
      });
      return;
    }

    res.locals.auth = identity;

    next();
  } catch {
    res.status(503).json({
      success: false,
      message: "Authentication service unavailable.",
    });
  }
}

function requireRole(...allowedRoles: UserRole[]) {
  return (
    _req: Request,
    res: Response,
    next: NextFunction
  ): void => {
    const identity = res.locals.auth as
      | ActiveIdentity
      | undefined;

    if (!identity) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!allowedRoles.includes(identity.role)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission.",
      });
      return;
    }

    next();
  };
}

export const verifyCustomer = requireRole("customer");

export const verifyTechnician = requireRole("technician");

export const verifyAdmin = requireRole("admin");
