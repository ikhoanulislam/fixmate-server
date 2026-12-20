import { Router } from "express";

import { env } from "../config/env.js";
import { createAccessToken } from "../lib/jwt.js";
import { getActiveIdentity } from "../lib/session.js";

import {
  verifyToken,
  verifyCustomer,
  verifyTechnician,
  verifyAdmin,
} from "../middleware/auth.js";

const router = Router();

router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.post("/token", async (req, res) => {
  const origin = req.headers.origin;

  if (origin && origin !== env.CLIENT_URL) {
    res.status(403).json({
      success: false,
      message: "Untrusted request origin.",
    });
    return;
  }

  try {
    const identity = await getActiveIdentity(req);

    if (!identity) {
      res.status(401).json({
        success: false,
        message: "Please sign in first.",
      });
      return;
    }

    const accessToken = createAccessToken({
      sub: identity.id,
      sid: identity.sessionId,
      role: identity.role,
    });

    res.json({
      success: true,
      accessToken,
      tokenType: "Bearer",
      expiresIn: 600,
    });
  } catch {
    res.status(503).json({
      success: false,
      message: "Unable to issue access token.",
    });
  }
});

router.get("/me", verifyToken, (_req, res) => {
  const { id, name, email, role, image } = res.locals.auth;

  res.json({
    success: true,
    user: { id, name, email, role, image },
  });
});

router.get(
  "/customer",
  verifyToken,
  verifyCustomer,
  (_req, res) => {
    res.json({
      success: true,
      message: "Customer access granted.",
    });
  }
);

router.get(
  "/technician",
  verifyToken,
  verifyTechnician,
  (_req, res) => {
    res.json({
      success: true,
      message: "Technician access granted.",
    });
  }
);

router.get(
  "/admin",
  verifyToken,
  verifyAdmin,
  (_req, res) => {
    res.json({
      success: true,
      message: "Admin access granted.",
    });
  }
);

export default router;
