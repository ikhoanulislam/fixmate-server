import { env } from "../config/env.js";

export async function uploadImage(
  buffer: Buffer
): Promise<string> {
  const form = new FormData();

  form.append("key", env.IMGBB_API_KEY);
  form.append("image", buffer.toString("base64"));

  const response = await fetch(
    "https://api.imgbb.com/1/upload",
    {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(30000),
    }
  );

  const result = await response.json();

  console.log("ImgBB HTTP status:", response.status);

  if (!response.ok || !result.success) {
    console.error("ImgBB error code:", result.error?.code);
    throw new Error("ImgBB rejected the upload.");
  }

  if (typeof result.data?.url !== "string") {
    throw new Error("Image URL missing.");
  }

  const url = new URL(result.data.url);

  if (
    url.protocol !== "https:" ||
    url.hostname !== "i.ibb.co"
  ) {
    throw new Error("Invalid image URL.");
  }

  return url.href;
}
