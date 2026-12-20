import { randomBytes } from "node:crypto";
import { auth } from "../lib/auth.js";
import { db, connectDatabase, disconnectDatabase } from "../lib/mongodb.js";

const technicians = [
  { name: "Rahim Ahmed", email: "demo.rahim@fixmate.example" },
  { name: "Tanvir Hasan", email: "demo.tanvir@fixmate.example" },
];

const catalogue = [
  ["Smartphone Screen Replacement", "Smartphone", 45, "phone"],
  ["Smartphone Battery Repair", "Smartphone", 25, "phone"],
  ["Laptop SSD Upgrade", "Laptop & PC", 35, "laptop"],
  ["Laptop Motherboard Repair", "Laptop & PC", 80, "laptop"],
  ["Professional AC Servicing", "AC", 30, "ac"],
  ["AC Cooling System Repair", "AC", 55, "ac"],
  ["Refrigerator Cooling Repair", "Refrigerator", 40, "fridge"],
  ["Refrigerator Compressor Service", "Refrigerator", 90, "fridge"],
  ["LED TV Display Repair", "TV", 75, "tv"],
  ["TV Power Supply Repair", "TV", 35, "tv"],
  ["Washing Machine Motor Repair", "Washing Machine", 65, "washer"],
  ["Washing Machine Drainage Repair", "Washing Machine", 30, "washer"],
  ["Home Electrical Wiring Repair", "Electrical", 40, "electrical"],
  ["Switch and Socket Replacement", "Electrical", 20, "electrical"],
] as const;

async function main() {
  await connectDatabase();

  for (const technician of technicians) {
    const existing = await db.collection("users").findOne({
      email: technician.email,
    });

    if (!existing) {
      await auth.api.signUpEmail({
        body: {
          name: technician.name,
          email: technician.email,
          password: "DemoAa1!" + randomBytes(18).toString("hex"),
          role: "technician",
        },
      });
    }

    const user = await db.collection("users").findOne({
      email: technician.email,
    });

    if (user?.role !== "technician") {
      throw new Error("Demo technician role conflict.");
    }
  }

  for (const [index, item] of catalogue.entries()) {
    const [title, category, basePrice, sticker] = item;
    const technician = technicians[index % technicians.length];

    await db.collection("services").updateOne(
      { demoKey: `fixmate-demo-${index + 1}` },
      {
        $setOnInsert: {
          demoKey: `fixmate-demo-${index + 1}`,
          title,
          category,
          basePrice,
          description: `Professional ${title.toLowerCase()} including device inspection, fault diagnosis and repair support.`,
          image: `/images/stickers/${sticker}.svg`,
          estimatedDuration: `${index % 3 + 1} hours`,
          serviceMode: index % 2 === 0 ? "Home Visit" : "Shop Drop-off",
          serviceArea: index % 2 === 0 ? "Dhaka" : "Khulna",
          technicianName: technician.name,
          technicianEmail: technician.email,
          approvalStatus: "approved",
          isAvailable: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );
  }

  console.log("Demo catalogue count:",
    await db.collection("services").countDocuments({
      demoKey: { $exists: true },
    })
  );
}

main()
  .catch((error) => {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
  })
  .finally(disconnectDatabase);
