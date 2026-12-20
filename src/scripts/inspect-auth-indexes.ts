import {
  db,
  connectDatabase,
  disconnectDatabase,
} from "../lib/mongodb.js";

async function inspectIndexes() {
  await connectDatabase();

  for (const name of ["users", "session", "account", "verification"]) {
    console.log(`\n========== ${name} ==========`);

    try {
      const indexes = await db.collection(name).indexes();
      console.dir(indexes, { depth: null });
    } catch (error) {
      console.log(error instanceof Error ? error.message : "Unknown error");
    }
  }

  const existing = await db.collection("users").findOne(
    { email: "admin@gmail.com" },
    { projection: { _id: 1, email: 1, role: 1 } }
  );

  console.log("\n========== ADMIN ACCOUNT ==========");
  console.log(existing || "Admin account does not exist");
}

inspectIndexes()
  .catch(console.error)
  .finally(disconnectDatabase);
