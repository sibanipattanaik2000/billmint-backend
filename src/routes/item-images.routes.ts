
import { Router, Response } from "express";
import multer from "multer";
import { authenticate, AuthRequest } from "../middleware/auth";
import { asyncHandler, AppError } from "../middleware/errorHandler";
import { uploadItemImage } from "../services/r2.service";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/avif",
    ];

    if (!allowed.includes(file.mimetype)) {
      callback(new AppError("Unsupported image format", 400));
      return;
    }

    callback(null, true);
  },
});

router.post(
  "/",
  authenticate,
  upload.single("file"),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.businessId) {
      throw new AppError("Business not selected", 400);
    }

    if (!req.file) {
      throw new AppError("Please select an image", 400);
    }

    const uploaded = await uploadItemImage(
      req.businessId,
      req.file,
    );

    res.status(201).json({
      success: true,
      data: uploaded,
    });
  }),
);

export default router;
