import { Router } from "express";
import { db } from "../db/database.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();

// GET - View a public user profile
router.get("/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (
            !Number.isInteger(id) ||
            id <= 0 ||
            id > 2147483647
        ) {
            return res.status(400).json({
                error: "Invalid user ID"
            });
        }

        // Only select public account fields
        const user = await (db as any)
            .selectFrom("users")
            .select(["id", "username"])
            .where("id", "=", id)
            .executeTakeFirst();

        if (!user) {
            return res.status(404).json({
                error: "User not found"
            });
        }

        return res.status(200).json(user);

    } catch (err) {
        console.error("Failed to retrieve user:", err);

        return res.status(500).json({
            error: "Failed to retrieve user"
        });
    }
});

export { router };
