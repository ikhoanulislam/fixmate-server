import { db, connectDatabase, disconnectDatabase } from "../lib/mongodb.js";

async function main() {
  await connectDatabase();

  try {
    const bookings = await db.collection("bookings")
      .find({}, {
        projection: {
          serviceTitle: 1,
          customerEmail: 1,
          technicianEmail: 1,
          status: 1,
          paymentStatus: 1
        }
      })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray();

    console.log("Total bookings:",
      await db.collection("bookings").countDocuments());

    console.table(bookings);

    const technicians = await db.collection("users")
      .find({ role: "technician" }, {
        projection: {
          name: 1,
          email: 1,
          role: 1
        }
      })
      .toArray();

    console.table(technicians);
  } finally {
    await disconnectDatabase();
  }
}

main().catch(console.error);
