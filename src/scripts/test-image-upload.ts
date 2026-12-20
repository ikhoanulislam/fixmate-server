import { readFile } from "node:fs/promises";
import { uploadImage } from "../lib/image-upload.js";

async function main() {
  const path = "../client/public/images/hero/mascot.webp";

  console.log("Reading image...");

  const buffer = await readFile(path);

  console.log("Image size:", buffer.length, "bytes");
  console.log("Uploading to ImgBB...");

  const url = await uploadImage(buffer);

  console.log("PASS: Image uploaded successfully");
  console.log("Image URL:", url);
}

main().catch((error) => {
  console.error("FAIL:", error.name);
  console.error("Error code:", error.code ?? error.cause?.code ?? "Unknown");
  process.exitCode = 1;
});
