import multer from "multer";
import type { Request, Response, NextFunction } from "express";

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 15,
    fieldSize: 10000,
  },

  fileFilter: (_req, file, callback) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowed.includes(file.mimetype)) {
      callback(new Error("Only JPG, PNG and WebP are allowed."));
      return;
    }

    callback(null, true);
  },
});

export function uploadServiceImage(
  req: Request,
  res: Response,
  next: NextFunction
) {
  upload.single("image")(req, res, (error) => {
    if (error) {
      res.status(400).json({
        success: false,
        message: "Invalid image. Maximum size is 5 MB.",
      });
      return;
    }

    const buffer = req.file?.buffer;

    if (buffer) {
      const jpeg =
        buffer.length >= 3 &&
        buffer[0] === 255 &&
        buffer[1] === 216 &&
        buffer[2] === 255;

      const png =
        buffer.subarray(0, 8).toString("hex") ===
        "89504e470d0a1a0a";

      const webp =
        buffer.subarray(0, 4).toString() === "RIFF" &&
        buffer.subarray(8, 12).toString() === "WEBP";

      if (!jpeg && !png && !webp) {
        res.status(400).json({
          success: false,
          message: "Invalid image content.",
        });
        return;
      }
    }

    next();
  });
}
