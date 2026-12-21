import paymentRoutes, { webhook } from "./routes/payment.routes.js";
import bookingRoutes from "./routes/booking.routes.js";
import serviceRoutes from "./routes/service.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import securityRoutes from "./routes/security.routes.js";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.js";
import express from "express";
import cors from "cors";
import { createRequire } from "node:module";
import { env } from "./config/env.js";
import { db } from "./lib/mongodb.js";

const app = express();

app.disable("x-powered-by");

const require = createRequire(import.meta.url);
const helmet = require("helmet") as typeof import("helmet").default;

app.use(helmet());

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

app.all("/api/auth/*splat", toNodeHandler(auth));

app.use("/api/payments/webhook", webhook);
app.use(express.json({ limit: "1mb" }));

app.use("/api/security", securityRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/payments", paymentRoutes);

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Welcome to FixMate API",
  });
});

app.get("/api/health", async (_req, res) => {
  try {
    await db.command({ ping: 1 });

    res.status(200).json({
      success: true,
      service: "FixMate API",
      status: "running",
      database: "connected",
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      success: false,
      service: "FixMate API",
      status: "degraded",
      database: "disconnected",
      timestamp: new Date().toISOString(),
    });
  }
});

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found",
  });
});

export default app;



