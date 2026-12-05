import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
import type { Request, Response, NextFunction } from "express";

export const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
];

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_PHOTO_SIZE,
        files: 1,
        fields: 10,
        fieldSize: 20 * 1024
    }
}).single("photo");

export function uploadPhoto(
    req: Request,
    res: Response,
    next: NextFunction
) {
    upload(req, res, async (error) => {
        if (error) {
            if (error.code === "LIMIT_FILE_SIZE") {
                return res.status(413).json({
                    error: "Photo must be 5 MB or smaller."
                });
            }

            return res.status(400).json({
                error: "Invalid photo upload. Only one photo is allowed."
            });
        }

        // Photos are optional
        if (!req.file) {
            return next();
        }

        try {
            const detectedType = await fileTypeFromBuffer(
                req.file.buffer
            );

            if (
                !detectedType ||
                !allowedTypes.includes(detectedType.mime) ||
                detectedType.mime !== req.file.mimetype
            ) {
                return res.status(415).json({
                    error: "Only JPEG, PNG and WebP images are supported."
                });
            }

            next();
        } catch {
            return res.status(400).json({
                error: "Unable to validate the uploaded image."
            });
        }
    });
}