import { auth } from "../lib/auth.js";
import {
  db,
  connectDatabase,
  disconnectDatabase,
} from "../lib/mongodb.js";

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password || password.length < 12) {
    throw new Error("Admin email and strong password required.");
  }

  await connectDatabase();

  const existing = await db.collection("users").findOne({ email });

  if (existing) {
    throw new Error("Account already exists. No role was changed.");
  }

  await auth.api.signUpEmail({
    body: {
      name: "FixMate Administrator",
      email,
      password,
    },
  });

  const result = await db.collection("users").updateOne(
    { email, role: "customer" },
    {
      $set: {
        role: "admin",
        updatedAt: new Date(),
      },
    }
  );

  if (result.modifiedCount !== 1) {
    throw new Error("Admin role update failed.");
  }

  const admin = await db.collection("users").findOne(
    { email },
    {
      projection: {
        name: 1,
        email: 1,
        role: 1,
      },
    }
  );

  console.log("Admin account created successfully");
  console.log(admin);
}

seedAdmin()
  .catch((error) => {
    console.error("Admin seed failed:", error.name, error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });

