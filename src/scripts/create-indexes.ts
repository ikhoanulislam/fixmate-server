import {
  db,
  connectDatabase,
  disconnectDatabase,
} from "../lib/mongodb.js";

async function createIndexes() {
  try {
    await connectDatabase();

    await db.collection("users").createIndex(
      { email: 1 },
      { name: "users_email_uidx", unique: true }
    );

    await db.collection("users").createIndex(
      { role: 1 }
    );

    await db.collection("services").createIndex({
      approvalStatus: 1,
      isAvailable: 1,
      createdAt: -1,
    });

    await db.collection("services").createIndex({
      category: 1,
      serviceMode: 1,
      basePrice: 1,
    });

    await db.collection("services").createIndex({
      technicianEmail: 1,
    });

    await db.collection("bookings").createIndex({
      customerEmail: 1,
      createdAt: -1,
    });

    await db.collection("bookings").createIndex({
      technicianEmail: 1,
      status: 1,
    });

    await db.collection("bookings").createIndex(
      { customerEmail: 1, serviceId: 1 },
      {
        unique: true,
        partialFilterExpression: {
          status: {
            $in: ["requested", "accepted", "in-progress"],
          },
        },
      }
    );

    await db.collection("payments").createIndex(
      { bookingId: 1 },
      { unique: true }
    );

    await db.collection("payments").createIndex(
      { stripeSessionId: 1 },
      { unique: true }
    );

    await db.collection("payments").createIndex({
      customerEmail: 1,
      paidAt: -1,
    });

    console.log("All database indexes created successfully.");

    for (const name of [
      "users",
      "services",
      "bookings",
      "payments",
    ]) {
      const indexes = await db.collection(name).indexes();

      console.log(`${name}: ${indexes.length} indexes`);
    }
  } finally {
    await disconnectDatabase();
  }
}

createIndexes().catch((error) => {
  console.error("Index creation failed:", error.name);
  process.exitCode = 1;
});

