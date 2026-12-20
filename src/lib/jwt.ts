import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const roles = [
  "customer",
  "technician",
  "admin",
] as const;

export type UserRole = (typeof roles)[number];

export function isUserRole(value: unknown): value is UserRole {
  return roles.some((role) => role === value);
}

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  role: UserRole;
}

export function createAccessToken(
  payload: AccessTokenPayload
): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "10m",
    issuer: "fixmate-api",
    audience: "fixmate-client",
  });
}

export function verifyAccessToken(
  token: string
): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ["HS256"],
    issuer: "fixmate-api",
    audience: "fixmate-client",
  });

  if (
    typeof decoded === "string" ||
    typeof decoded.sub !== "string" ||
    typeof decoded.sid !== "string" ||
    typeof decoded.exp !== "number" ||
    !isUserRole(decoded.role)
  ) {
    throw new Error("Invalid access token payload.");
  }

  return {
    sub: decoded.sub,
    sid: decoded.sid,
    role: decoded.role,
  };
}
