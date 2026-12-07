import "dotenv/config";
import { randomUUID } from "node:crypto";
import {
    S3Client,
    PutObjectCommand,
    GetObjectCommand,
    DeleteObjectCommand
} from "@aws-sdk/client-s3";

export const storageBucket =
    process.env.S3_BUCKET || "listing-photos";

export const storageClient = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION || "us-east-1",
    forcePathStyle:
        process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
    },
});

// Upload a photo to object storage
export async function savePhoto(
    file: Express.Multer.File
): Promise<string> {
    const key = `listings/${randomUUID()}`;

    await storageClient.send(new PutObjectCommand({
        Bucket: storageBucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype
    }));

    return key;
}

// Retrieve a photo from object storage
export async function getPhoto(key: string) {
    return storageClient.send(new GetObjectCommand({
        Bucket: storageBucket,
        Key: key
    }));
}

// Delete a photo from object storage
export async function deletePhoto(key: string) {
    await storageClient.send(new DeleteObjectCommand({
        Bucket: storageBucket,
        Key: key
    }));
}