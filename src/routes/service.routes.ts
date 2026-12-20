import { Router } from "express";
import { ObjectId, type Document } from "mongodb";

import { db } from "../lib/mongodb.js";
import { uploadImage } from "../lib/image-upload.js";
import type { ActiveIdentity } from "../lib/session.js";

import {
  verifyToken,
  verifyTechnician,
} from "../middleware/auth.js";

import {
  uploadServiceImage,
} from "../middleware/upload.js";

import {
  serviceSchema,
  availabilitySchema,
  serviceCategories,
} from "../validators/service.validator.js";

const router = Router();
const services = db.collection("services");
const bookings = db.collection("bookings");

function serialize(doc: Document) {
  const { _id, ...data } = doc;
  return { ...data, id: String(_id) };
}

// PUBLIC: Search, filter and sort services
router.get("/", async (req, res) => {
  const filter: Document = {
    approvalStatus: "approved",
    isAvailable: true,
  };

  const search = String(req.query.search ?? "")
    .trim()
    .slice(0, 100);

  const category = String(req.query.category ?? "");
  const mode = String(req.query.mode ?? "");
  const sort = String(req.query.sort ?? "newest");

  if (search) {
    const escaped = search.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );

    filter.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { category: { $regex: escaped, $options: "i" } },
    ];
  }

  if (category && category !== "all") {
    if (!(serviceCategories as readonly string[]).includes(category)) {
      res.status(400).json({
        message: "Invalid category.",
      });
      return;
    }

    filter.category = category;
  }

  if (mode && mode !== "all") {
    if (!["Home Visit", "Shop Drop-off"].includes(mode)) {
      res.status(400).json({
        message: "Invalid service mode.",
      });
      return;
    }

    filter.serviceMode = mode;
  }

  const sortOptions: Record<string, 1 | -1> =
    sort === "price-asc"
      ? { basePrice: 1, _id: 1 }
      : sort === "price-desc"
        ? { basePrice: -1, _id: -1 }
        : { createdAt: -1, _id: -1 };

  const page = Math.max(
    1,
    Math.min(10000, Math.floor(Number(req.query.page) || 1))
  );

  const limit = Math.max(
    1,
    Math.min(100, Math.floor(Number(req.query.limit) || 12))
  );

  const [items, total] = await Promise.all([
    services.find(filter)
      .sort(sortOptions)
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),

    services.countDocuments(filter),
  ]);

  res.json({
    success: true,
    items: items.map(serialize),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
});

// TECHNICIAN: Own services
router.get(
  "/my",
  verifyToken,
  verifyTechnician,
  async (_req, res) => {
    const user = res.locals.auth as ActiveIdentity;

    const items = await services.find({
      technicianEmail: user.email,
    }).sort({ createdAt: -1 }).toArray();

    res.json({
      success: true,
      items: items.map(serialize),
    });
  }
);

// PUBLIC: Service details
router.get("/:id", async (req, res) => {
  if ((typeof req.params.id !== "string" || (typeof req.params.id !== "string" || !ObjectId.isValid(req.params.id)))) {
    res.status(400).json({ message: "Invalid service ID." });
    return;
  }

  const service = await services.findOne({
    _id: new ObjectId(req.params.id),
    approvalStatus: "approved",
    isAvailable: true,
  });

  if (!service) {
    res.status(404).json({
      message: "Service not found.",
    });
    return;
  }

  const technician = await db.collection("users").findOne(
    { email: service.technicianEmail },
    {
      projection: {
        _id: 0,
        name: 1,
        image: 1,
        area: 1,
        bio: 1,
      },
    }
  );

  res.json({
    success: true,
    service: serialize(service),
    technician,
  });
});

// TECHNICIAN: Create service
router.post(
  "/",
  verifyToken,
  verifyTechnician,
  uploadServiceImage,
  async (req, res) => {
    const user = res.locals.auth as ActiveIdentity;
    const parsed = serviceSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        message: "Invalid service information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    if (!req.file) {
      res.status(400).json({
        message: "Service image is required.",
      });
      return;
    }

    const image = await uploadImage(req.file.buffer);

    const service = {
      ...parsed.data,
      image,
      technicianName: user.name,
      technicianEmail: user.email,
      approvalStatus: "pending",
      isAvailable: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await services.insertOne(service);

    res.status(201).json({
      success: true,
      message: "Service submitted for approval.",
      service: {
        ...service,
        id: result.insertedId.toString(),
      },
    });
  }
);

// TECHNICIAN: Edit own service
router.patch(
  "/:id",
  verifyToken,
  verifyTechnician,
  uploadServiceImage,
  async (req, res) => {
    const user = res.locals.auth as ActiveIdentity;

    if ((typeof req.params.id !== "string" || (typeof req.params.id !== "string" || !ObjectId.isValid(req.params.id)))) {
      res.status(400).json({ message: "Invalid service ID." });
      return;
    }

    const parsed = serviceSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        message: "Invalid service information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const filter = {
      _id: new ObjectId(req.params.id),
      technicianEmail: user.email,
    };

    const existing = await services.findOne(filter);

    if (!existing) {
      res.status(404).json({ message: "Service not found." });
      return;
    }

    const image = req.file
      ? await uploadImage(req.file.buffer)
      : existing.image;

    const result = await services.updateOne(filter, {
      $set: {
        ...parsed.data,
        image,
        approvalStatus: "pending",
        updatedAt: new Date(),
      },
    });

    if (!result.matchedCount) {
      res.status(404).json({ message: "Service not found." });
      return;
    }

    res.json({
      success: true,
      message: "Service updated. Approval required again.",
    });
  }
);

// TECHNICIAN: Availability toggle
router.patch(
  "/:id/availability",
  verifyToken,
  verifyTechnician,
  async (req, res) => {
    const user = res.locals.auth as ActiveIdentity;
    const parsed = availabilitySchema.safeParse(req.body);

    if ((typeof req.params.id !== "string" || (typeof req.params.id !== "string" || !ObjectId.isValid(req.params.id))) || !parsed.success) {
      res.status(400).json({
        message: "Invalid service or availability.",
      });
      return;
    }

    const result = await services.updateOne(
      {
        _id: new ObjectId(req.params.id),
        technicianEmail: user.email,
      },
      {
        $set: {
          isAvailable: parsed.data.isAvailable,
          updatedAt: new Date(),
        },
      }
    );

    if (!result.matchedCount) {
      res.status(404).json({ message: "Service not found." });
      return;
    }

    res.json({
      success: true,
      message: "Availability updated.",
    });
  }
);

// TECHNICIAN: Delete own service
router.delete(
  "/:id",
  verifyToken,
  verifyTechnician,
  async (req, res) => {
    const user = res.locals.auth as ActiveIdentity;

    if ((typeof req.params.id !== "string" || (typeof req.params.id !== "string" || !ObjectId.isValid(req.params.id)))) {
      res.status(400).json({ message: "Invalid service ID." });
      return;
    }

    const filter = {
      _id: new ObjectId(req.params.id),
      technicianEmail: user.email,
    };

    const existing = await services.findOne(filter);

    if (!existing) {
      res.status(404).json({ message: "Service not found." });
      return;
    }

    const activeBooking = await bookings.findOne({
      serviceId: {
        $in: [
          req.params.id,
          new ObjectId(req.params.id),
        ],
      },
      status: {
        $in: ["requested", "accepted", "in-progress"],
      },
    });

    if (activeBooking) {
      res.status(409).json({
        message: "Cannot delete a service with active bookings.",
      });
      return;
    }

    const result = await services.deleteOne(filter);

    if (!result.deletedCount) {
      res.status(404).json({ message: "Service not found." });
      return;
    }

    res.json({
      success: true,
      message: "Service deleted.",
    });
  }
);

router.use((
  _error: unknown,
  _req: import("express").Request,
  res: import("express").Response,
  _next: import("express").NextFunction
) => {
  res.status(500).json({
    success: false,
    message: "Unable to complete service request.",
  });
});

export default router;
