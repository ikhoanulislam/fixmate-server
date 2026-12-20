import {
  db,
  connectDatabase,
  disconnectDatabase,
} from "../lib/mongodb.js";

async function fixAuthIndex() {
  await connectDatabase();

  if (db.databaseName !== "fixmate_a9") {
    throw new Error("Unexpected database. Migration aborted.");
  }

  const users = db.collection("users");
  const indexes = await users.indexes();

  const legacy = indexes.find(
    (index) =>
      index.name === "email_1" &&
      index.unique === true &&
      index.key.email === 1 &&
      Object.keys(index.key).length === 1
  );

  const before = await users.countDocuments();

  if (legacy) {
    await users.dropIndex("email_1");
    console.log("Legacy email index removed.");
  }

  try {
    await users.createIndex(
      { email: 1 },
      {
        name: "users_email_uidx",
        unique: true,
      }
    );
  } catch (error) {
    if (legacy) {
      await users.createIndex(
        { email: 1 },
        { name: "email_1", unique: true }
      );
    }
    throw error;
  }

  const after = await users.countDocuments();

  console.log("Users before:", before);
  console.log("Users after:", after);
  console.log("Current indexes:", await users.indexes());

  if (before !== after) {
    throw new Error("Unexpected user count change.");
  }

  console.log("Auth index migration completed.");
}

fixAuthIndex()
  .catch((error) => {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(disconnectDatabase);
