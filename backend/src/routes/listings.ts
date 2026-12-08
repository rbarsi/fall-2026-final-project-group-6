import { Router } from "express";
import { sql } from "kysely";
import { db } from '../db/database.js';
import { requireAuth } from "../middleware/requireAuth.js";
import { findCampusLocation } from "./locations.js";

import { uploadPhoto } from "../middleware/uploadPhoto.js";
import {
    savePhoto,
    getPhoto,
    deletePhoto
} from "../services/storage.js";

const router = Router();

// Listings with the coordinates of their campus location
function selectListingsWithCoordinates() {
    return (db as any)
        .selectFrom("listings")
        .leftJoin("campus_locations", "campus_locations.id", "listings.location_id")
        .selectAll("listings")
        .select(["campus_locations.latitude", "campus_locations.longitude"]);
}

// The search column is only used for searching
function withoutSearchVector({ search_vector, ...listing }: any) {
    return listing;
}


router.get("/", async (req, res) => {
    try {
        const { q, nearLocationId, radiusMeters } = req.query;

        if (q != undefined && typeof q !== "string") {
            return res.status(400).json({
                error: "Search must be a single text value."
            });
        }

        const search = (q ?? "").trim();

        if (search.length > 200) {
            return res.status(400).json({
                error: "Search is too long."
            });
        }

        let query = selectListingsWithCoordinates();

        const radiusSearch =
            nearLocationId !== undefined ||
            radiusMeters !== undefined;

        // Apply location-based searching
        if (radiusSearch) {
            if (
                typeof nearLocationId !== "string" ||
                typeof radiusMeters !== "string" ||
                !/^\d+$/.test(nearLocationId) ||
                !/^\d+(\.\d+)?$/.test(radiusMeters)
            ) {
                return res.status(400).json({
                    error: "A valid campus location and radius are required."
                });
            }

            const radius = Number(radiusMeters);

            if (
                !Number.isFinite(radius) ||
                radius <= 0 ||
                radius > 5000
            ) {
                return res.status(400).json({
                    error: "Radius must be greater than 0 and at most 5000 meters."
                });
            }

            const campusLocation =
                await findCampusLocation(nearLocationId);

            if (!campusLocation) {
                return res.status(400).json({
                    error: "Please choose a valid campus location."
                });
            }

            // Geographic point for each listing
            const listingPoint = sql`
                ST_SetSRID(
                    ST_MakePoint(
                        campus_locations.longitude,
                        campus_locations.latitude
                    ),
                    4326
                )::geography
            `;

            // Geographic point selected by the user
            const selectedPoint = sql`
                ST_SetSRID(
                    ST_MakePoint(
                        ${campusLocation.longitude}::double precision,
                        ${campusLocation.latitude}::double precision
                    ),
                    4326
                )::geography
            `;

            const distance = sql<number>`
                ST_Distance(
                    ${listingPoint},
                    ${selectedPoint}
                )
            `;

            query = query
                .where(sql<boolean>`
                    ST_DWithin(
                        ${listingPoint},
                        ${selectedPoint},
                        ${radius}::double precision
                    )
                `)
                .select(distance.as("distance_meters"))
                .orderBy(distance, "asc");
        }

        // Preserve existing text searching
        if (search) {
            const searchQuery =
                sql`websearch_to_tsquery('english', ${search})`;

            query = query
                .where(sql`
                    listings.search_vector @@ ${searchQuery}
                `)
                .orderBy(sql`
                    ts_rank(
                        listings.search_vector,
                        ${searchQuery}
                    ) desc
                `)
                .orderBy("listings.created_at", "desc");
        }

        // Stable ordering when distances are equal
        if (radiusSearch) {
            query = query.orderBy("listings.id", "asc");
        }

        const listings = await query.execute();

        res.json(listings.map(withoutSearchVector));

    } catch (err) {
        console.error("FAILED to fetch listings:", err);

        res.status(500).json({
            error: "FAILED to fetch listings"
        });
    }
});


// Retrieve the photo attached to a listing
router.get("/:id/photo", async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (
            !Number.isInteger(id) ||
            id <= 0 ||
            id > 2147483647
        ) {
            return res.status(400).json({
                error: "Invalid listing ID."
            });
        }

        const listing = await (db as any)
            .selectFrom("listings")
            .select("photo_key")
            .where("id", "=", id)
            .executeTakeFirst();

        if (!listing?.photo_key) {
            return res.status(404).json({
                error: "Listing photo not found."
            });
        }

        const photo = await getPhoto(listing.photo_key);

        if (!photo.Body) {
            return res.status(404).json({
                error: "Photo not found."
            });
        }

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (
            !photo.ContentType ||
            !allowedTypes.includes(photo.ContentType)
        ) {
            return res.status(415).json({
                error: "Unsupported photo type."
            });
        }

        const image = await photo.Body.transformToByteArray();

        res.setHeader("Content-Type", photo.ContentType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        // A listing's photo never changes, so browsers can keep it for a day.
        // This also keeps us under the storage provider's free daily download limit.
        res.setHeader("Cache-Control", "private, max-age=86400");

        return res.send(Buffer.from(image));

    } catch (error) {
        console.error("Failed to retrieve photo:", error);

        return res.status(502).json({
            error: "Failed to retrieve listing photo."
        });
    }
});

router.get("/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);

        // Check for a valid ID
        if (
            !Number.isInteger(id) ||
            id <= 0 ||
            id > 2147483647
        ) {
            res.status(400).json({
                error: "Invalid listing ID"
            });
            return;
        }

        // Find the listing
        const listing = await selectListingsWithCoordinates()
            .where("listings.id", "=", id)
            .executeTakeFirst();

        if (!listing) {
            res.status(404).json({
                error: "Listing not found"
            });
            return;
        }

        res.status(200).json(withoutSearchVector(listing));

    } catch (err) {
        console.error("Failed to retrieve listing:", err);

        res.status(500).json({
            error: "Failed to retrieve listing"
        });
    }
});

// Allows My Listings to only show user created listings
router.get("/user/mine", requireAuth, async (req, res) => {
    try {
        const userId = req.session.userId;

        const listings = await selectListingsWithCoordinates()
            .where("listings.user_id", "=", userId)
            .execute();

        const sanitizedListings = listings.map((item: any) => {
            const { search_vector, ...listing } = item;
            return listing;
        });

        res.json(sanitizedListings);

    } catch (err) {
        console.error("Failed to fetch user listings:", err);

        res.status(500).json({
            error: "FAILED to fetch your listings."
        });
    }
});

router.put('/:id', requireAuth, async (req, res) => {
    try {
        const id = parseInt(req.params.id as string);

        if (isNaN(id)) {
            return res.status(400).json({
                error: 'Invalid listing ID format. Must be a number.'
            });
        }

        const userId = req.session.userId!;

        const {
            title,
            category,
            description,
            status,
            location_id
        } = req.body;

        const existingListing = await (db as any)
            .selectFrom('listings')
            .selectAll()
            .where('id', '=', id)
            .executeTakeFirst();

        if (!existingListing) {
            return res.status(404).json({
                error: 'Listing NOT found'
            });
        }

        if (existingListing.user_id != userId) {
            return res.status(403).json({
                error: 'FORBIDDEN. You can only edit your own listings!'
            });
        }

        const updateData: Record<string, any> = {};

        if (title != undefined) updateData.title = title;
        if (category != undefined) updateData.category = category;
        if (description != undefined) updateData.description = description;

        if (status != undefined) {
            const cleanStatus =
                typeof status == 'string'
                    ? status.trim().toLowerCase()
                    : '';

            if (
                cleanStatus != 'lost' &&
                cleanStatus != 'found' &&
                cleanStatus != 'reunited'
            ) {
                return res.status(400).json({
                    error: 'Status must be lost, found OR reunited.'
                });
            }

            updateData.status = cleanStatus;

            if (
                cleanStatus == 'reunited' &&
                existingListing.status != 'reunited'
            ) {
                const now = new Date();
                const year = now.getFullYear();
                const month = String(now.getMonth() + 1).padStart(2, '0');
                const day = String(now.getDate()).padStart(2, '0');

                updateData.reunited_on = `${year}-${month}-${day}`;

            } else if (cleanStatus != 'reunited') {
                updateData.reunited_on = null;
            }
        }

        // Change to another campus location
        if (location_id != undefined) {
            const campusLocation = await findCampusLocation(location_id);

            if (!campusLocation) {
                return res.status(400).json({
                    error: 'Please choose a valid campus location.'
                });
            }

            updateData.location_id = campusLocation.id;
            updateData.location = campusLocation.name;
        }

        if (Object.keys(updateData).length == 0) {
            return res.status(400).json({
                error: 'No update fields provided.'
            });
        }

        const updatedListing = await (db as any)
            .updateTable("listings")
            .set(updateData)
            .where("id", "=", id)
            .where("user_id", "=", userId)
            .returning("id")
            .executeTakeFirst();

        if (!updatedListing) {
            return res.status(404).json({
                error: "Listing no longer exists"
            });
        }

        res.json({
            success: true,
            message: 'Listing updated successfully! '
        });

    } catch (err) {
        console.error('Failed to update listing:', err);

        res.status(500).json({
            error: 'Failed to update listing'
        });
    }
});

// Create a listing with an optional photo
router.post("/", requireAuth, uploadPhoto, async (req, res) => {
    let photoKey: string | null = null;

    try {
        // Get information from the request
        const {
            title,
            description,
            category,
            status,
            location_id,
            listing_date,
        } = req.body;

        // Get the logged-in user's ID
        const userId = req.session.userId;

        // Check that all required fields are provided
        if (
            typeof title !== "string" ||
            typeof description !== "string" ||
            typeof category !== "string" ||
            typeof status !== "string" ||
            typeof listing_date !== "string" ||
            location_id == undefined ||
            !title.trim() ||
            !description.trim() ||
            !category.trim() ||
            !status.trim() ||
            !listing_date.trim()
        ) {
            return res.status(400).json({
                error: "Title, description, category, status, location_id, and date are required."
            });
        }

        // Check maximum field lengths
        if (
            title.trim().length > 255 ||
            description.trim().length > 5000 ||
            category.trim().length > 50
        ) {
            return res.status(400).json({
                error: "One or more fields are too long."
            });
        }

        // Make sure status is lost or found
        const cleanStatus = status.trim().toLowerCase();

        if (cleanStatus !== "lost" && cleanStatus !== "found") {
            return res.status(400).json({
                error: "Status must be lost or found."
            });
        }

        // Validate the date
        const datePattern = /^\d{4}-\d{2}-\d{2}$/;

        if (!datePattern.test(listing_date)) {
            return res.status(400).json({
                error: "Date must be in YYYY-MM-DD format."
            });
        }

        const date = new Date(listing_date + "T00:00:00Z");

        if (
            Number.isNaN(date.getTime()) ||
            date.toISOString().slice(0, 10) !== listing_date
        ) {
            return res.status(400).json({
                error: "Please enter a valid date."
            });
        }

        // Make sure the location is one of the campus locations
        const campusLocation = await findCampusLocation(location_id);

        if (!campusLocation) {
            return res.status(400).json({
                error: "Please choose a valid campus location."
            });
        }

        // Make sure the user is logged in
        if (!userId) {
            return res.status(401).json({
                error: "Please log in first."
            });
        }

        // Upload the optional listing photo
        if (req.file) {
            try {
                photoKey = await savePhoto(req.file);

            } catch (error) {
                console.error("Photo upload failed:", error);

                return res.status(502).json({
                    error: "Failed to upload photo. Please try again."
                });
            }
        }

        // Create the new listing in PostgreSQL
        const [newListing] = await (db as any)
            .insertInto("listings")
            .values({
                title: title.trim(),
                description: description.trim(),
                category: category.trim(),
                status: cleanStatus,
                location: campusLocation.name,
                location_id: campusLocation.id,
                listing_date: listing_date,
                user_id: userId,
                photo_key: photoKey
            })
            .returningAll()
            .execute();

        // The photo reference has been saved successfully
        photoKey = null;

        // Return the newly created listing with its coordinates
        return res.status(201).json({
            ...withoutSearchVector(newListing),
            latitude: campusLocation.latitude,
            longitude: campusLocation.longitude
        });

    } catch (err) {
        // Clean up the uploaded photo if listing creation fails
        if (photoKey) {
            try {
                await deletePhoto(photoKey);

            } catch (cleanupError) {
                console.error("Photo cleanup failed:", cleanupError);
            }
        }

        console.error("FAILED to create listing:", err);

        return res.status(500).json({
            error: "FAILED to create listing"
        });
    }
});

router.delete('/:id', requireAuth, async (req, res) => {
    try {
        const id = parseInt(req.params.id as string);

        if (isNaN(id)) {
            return res.status(400).json({
                error: 'Invalid listing ID format. Must be a number.'
            });
        }

        const userId = req.session.userId!;

        const existingListing = await (db as any)
            .selectFrom("listings")
            .selectAll()
            .where("id", "=", id)
            .executeTakeFirst();

        if (!existingListing) {
            return res.status(404).json({
                error: "Listing NOT found"
            });
        }

        if (existingListing.user_id != userId) {
            return res.status(403).json({
                error: "FORBIDDEN: You can only delete your own posts!"
            });
        }

        const deletedListing = await (db as any)
            .deleteFrom("listings")
            .where("id", "=", id)
            .where("user_id", "=", userId)
            .returning("id")
            .executeTakeFirst();

        if (!deletedListing) {
            return res.status(404).json({
                error: "Listing no longer exists"
            });
        }

        // Delete the photo from object storage
        if (existingListing.photo_key) {
            try {
                await deletePhoto(existingListing.photo_key);

            } catch (cleanupError) {
                console.error(
                    "Deleted listing photo cleanup failed:",
                    cleanupError
                );
            }
        }

        res.json({
            success: true,
            message: 'Listings deleted successfully!'
        });

    } catch (err) {
        console.error('Failed to delete listing:', err);

        res.status(500).json({
            error: 'Failed to delete listing'
        });
    }
});

export { router };