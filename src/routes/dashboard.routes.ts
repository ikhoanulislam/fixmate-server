import { Router } from "express";
import { db } from "../lib/mongodb.js";
import { verifyToken } from "../middleware/auth.js";
import type { ActiveIdentity } from "../lib/session.js";

const router = Router();
router.get("/overview", verifyToken, async (_req, res) => {
  res.set("Cache-Control", "no-store");
  const { role, email } = res.locals.auth as ActiveIdentity;
  const bookingFilter = role === "admin" ? {} : role === "customer" ? { customerEmail: email } : { technicianEmail: email };
  const serviceFilter = role === "technician" ? { technicianEmail: email } : {};
  const bookings = db.collection("bookings");
  const services = db.collection("services");
  const users = db.collection("users");
  try {
    const statuses = ["requested", "accepted", "in-progress", "completed", "rejected", "cancelled"];
    const [counts, recent, metrics] = await Promise.all([
      Promise.all(statuses.map(async name => ({ name, value: await bookings.countDocuments({ ...bookingFilter, status: name }) }))),
      bookings.find(bookingFilter, { projection: { serviceTitle: 1, status: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(5).toArray(),
      role === "admin" ? Promise.all([
        users.countDocuments(), users.countDocuments({ role: "technician" }), services.countDocuments({ approvalStatus: "pending" }), bookings.countDocuments()
      ]) : role === "technician" ? Promise.all([
        services.countDocuments(serviceFilter), services.countDocuments({ ...serviceFilter, approvalStatus: "approved" }), services.countDocuments({ ...serviceFilter, approvalStatus: "pending" }), bookings.countDocuments({ ...bookingFilter, status: "requested" })
      ]) : Promise.all([
        bookings.countDocuments(bookingFilter), bookings.countDocuments({ ...bookingFilter, status: { $in: ["requested", "accepted", "in-progress"] } }), bookings.countDocuments({ ...bookingFilter, status: "completed" }), bookings.countDocuments({ ...bookingFilter, paymentStatus: "paid" })
      ])
    ]);
    res.json({ success: true, role, metrics, statuses: counts, recent: recent.map(b => ({ id: String(b._id), title: b.serviceTitle, status: b.status })) });
  } catch {
    res.status(503).json({ success: false, message: "Dashboard data unavailable." });
  }
});
export default router;
