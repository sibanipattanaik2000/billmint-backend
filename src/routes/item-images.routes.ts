import { Router, Response } from "express";
import multer from "multer";
import { authenticate, AuthRequest } from "../middleware/auth";
import { asyncHandler, AppError } from "../middleware/errorHandler";
import prisma from "../utils/prisma";

const router = Router();

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    if (!allowedTypes.includes(file.mimetype)) {
      callback(
        new AppError("Only JPG, PNG, WebP and AVIF images are allowed.", 400),
      );
      return;
    }

    callback(null, true);
  },
});

/*
=========================================================
UPLOAD ITEM IMAGE
POST /api/item-images
=========================================================
*/

router.post(
  "/",
  authenticate,
  upload.single("file"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.businessId) {
      throw new AppError("Business not selected.", 400);
    }

    if (!req.file) {
      throw new AppError("Please select an image.", 400);
    }

    if (!allowedTypes.includes(req.file.mimetype)) {
      throw new AppError("Unsupported image format.", 400);
    }

    const image = await prisma.itemImage.create({
      data: {
        businessId: req.businessId,
        fileName: req.file.originalname.slice(0, 255),
        mimeType: req.file.mimetype,
        byteSize: req.file.size,
        data: new Uint8Array(req.file.buffer),
      },
      select: {
        id: true,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        id: image.id,
      },
    });
  }),
);

/*
=========================================================
GET ITEM IMAGE
GET /api/item-images/:id

Image IDs are UUIDs. This endpoint exposes only the
image bytes, not business or item information.
=========================================================
*/

router.get(
  "/:id",
  asyncHandler(async (req, res: Response) => {
    const id = String(req.params.id);

    const image = await prisma.itemImage.findUnique({
      where: { id },
      select: {
        mimeType: true,
        data: true,
      },
    });

    if (!image) {
      throw new AppError("Image not found.", 404);
    }

    res.setHeader("Content-Type", image.mimeType);
    res.setHeader("Content-Length", image.data.length);
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("X-Content-Type-Options", "nosniff");

    res.status(200).send(Buffer.from(image.data));
  }),
);

export default router;
