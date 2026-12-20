import { Router } from "express";
import { ObjectId, MongoServerError } from "mongodb";
import { z } from "zod";
import { db } from "../lib/mongodb.js";
import type { ActiveIdentity } from "../lib/session.js";
import {
  verifyToken,
  verifyCustomer,
  verifyTechnician,
} from "../middleware/auth.js";

const router = Router();

interface BookingDocument {
  serviceId: string;
  serviceTitle: string;
  serviceImage: string;
  category: string;
  basePrice: number;
  technicianName: string;
  technicianEmail: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  address: string;
  preferredDate: string;
  problemDescription: string;
  status: string;
  paymentStatus: string;
  finalAmount: number;
  createdAt: Date;
  updatedAt: Date;
  statusHistory: {
    status: string;
    timestamp: Date;
  }[];
}

const bookings = db.collection<BookingDocument>("bookings");
const services = db.collection("services");

router.use(verifyToken);

router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

const bookingSchema = z.object({
  serviceId: z.string().regex(/^[a-fA-F0-9]{24}$/),
  customerPhone: z.string().trim().min(7).max(25),
  address: z.string().trim().min(5).max(300),
  preferredDate: z.iso.date(),
  problemDescription: z.string().trim().min(20).max(2000),
});

router.post("/", verifyCustomer, async (req, res) => {
  const parsed = bookingSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Please provide valid booking information.",
    });
  }

  const input = parsed.data;
  const user = res.locals.auth as ActiveIdentity;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  if (input.preferredDate < today) {
    return res.status(400).json({
      success: false,
      message: "Preferred date cannot be in the past.",
    });
  }

  const serviceId = new ObjectId(input.serviceId);

  const service = await services.findOne({
    _id: serviceId,
    approvalStatus: "approved",
    isAvailable: true,
  });

  if (!service) {
    return res.status(404).json({
      success: false,
      message: "Service is unavailable.",
    });
  }

  const booking = {
    serviceId: serviceId.toHexString(),
    serviceTitle: service.title,
    serviceImage: service.image,
    category: service.category,
    basePrice: service.basePrice,
    technicianName: service.technicianName,
    technicianEmail: service.technicianEmail,
    customerName: user.name,
    customerEmail: user.email,
    customerPhone: input.customerPhone,
    address: input.address,
    preferredDate: input.preferredDate,
    problemDescription: input.problemDescription,
    status: "requested",
    paymentStatus: "unpaid",
    finalAmount: service.basePrice,
    createdAt: new Date(),
    updatedAt: new Date(),
    statusHistory: [
      {
        status: "requested",
        timestamp: new Date(),
      },
    ],
  };

  try {
    const result = await bookings.insertOne(booking);

    return res.status(201).json({
      success: true,
      message: "Repair request submitted.",
      booking: {
        ...booking,
        id: result.insertedId.toHexString(),
      },
    });
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You already have an active booking for this service.",
      });
    }

    throw error;
  }
});

router.get("/my", verifyCustomer, async (_req, res) => {
  const user = res.locals.auth as ActiveIdentity;

  const items = await bookings
    .find({ customerEmail: user.email })
    .sort({ createdAt: -1 })
    .toArray();

  return res.json({
    success: true,
    items: items.map(({ _id, ...item }) => ({
      ...item,
      id: _id.toHexString(),
    })),
  });
});

router.get("/technician", verifyTechnician, async (_req, res) => {
  const user = res.locals.auth as ActiveIdentity;

  const items = await bookings
    .find({ technicianEmail: user.email })
    .sort({ createdAt: -1 })
    .toArray();

  return res.json({
    success: true,
    items: items.map(({ _id, ...item }) => ({
      ...item,
      id: _id.toHexString(),
    })),
  });
});

router.patch("/:id/cancel", verifyCustomer, async (req, res) => {
  const user = res.locals.auth as ActiveIdentity;
  const id = req.params.id;

  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid booking ID.",
    });
  }

  const result = await bookings.updateOne(
    {
      _id: new ObjectId(id),
      customerEmail: user.email,
      status: "requested",
      paymentStatus: "unpaid",
    },
    {
      $set: {
        status: "cancelled",
        updatedAt: new Date(),
      },
      $push: {
        statusHistory: {
          status: "cancelled",
          timestamp: new Date(),
        },
      },
    }
  );

  if (!result.matchedCount) {
    return res.status(409).json({
      success: false,
      message: "Booking cannot be cancelled.",
    });
  }

  return res.json({
    success: true,
    message: "Booking cancelled.",
  });
});

const transitionSchema = z.object({
  status: z.enum([
    "accepted",
    "rejected",
    "in-progress",
    "completed",
  ]),
  finalAmount: z.number().min(0.01).max(100000).optional(),
});

const previousStatus = {
  accepted: "requested",
  rejected: "requested",
  "in-progress": "accepted",
  completed: "in-progress",
} as const;

router.patch("/:id/status", verifyTechnician, async (req, res) => {
  const user = res.locals.auth as ActiveIdentity;
  const id = req.params.id;

  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid booking ID.",
    });
  }

  const parsed = transitionSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid status update.",
    });
  }

  const { status, finalAmount } = parsed.data;

  if (status === "completed" && finalAmount === undefined) {
    return res.status(400).json({
      success: false,
      message: "A positive final amount is required.",
    });
  }

  const result = await bookings.updateOne(
    {
      _id: new ObjectId(id),
      technicianEmail: user.email,
      status: previousStatus[status],
      paymentStatus: "unpaid",
    },
    {
      $set: {
        status,
        updatedAt: new Date(),
        ...(status === "completed"
          ? { finalAmount: Math.round(finalAmount! * 100) / 100 }
          : {}),
      },
      $push: {
        statusHistory: {
          status,
          timestamp: new Date(),
        },
      },
    }
  );

  if (!result.matchedCount) {
    return res.status(409).json({
      success: false,
      message: "Invalid job transition or booking unavailable.",
    });
  }

  return res.json({
    success: true,
    message: "Booking status updated.",
  });
});

router.use((
  error: unknown,
  _req: import("express").Request,
  res: import("express").Response,
  _next: import("express").NextFunction
) => {
  console.error("Booking API error:", error instanceof Error ? error.name : "Unknown");

  res.status(500).json({
    success: false,
    message: "Booking operation failed.",
  });
});

export default router;
