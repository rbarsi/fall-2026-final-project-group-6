
import { Kysely, sql } from "kysely";

export async function up(db: Kysely<any>): Promise<void> {
    // Enable PostGIS for geographic distance searches
    await sql`
        CREATE EXTENSION IF NOT EXISTS postgis
    `.execute(db);

    // Add a spatial index using existing campus coordinates
    await sql`
        CREATE INDEX campus_locations_geography_idx
        ON campus_locations
        USING GIST (
            (ST_SetSRID(
                ST_MakePoint(longitude, latitude),
                4326
            )::geography)
        )
    `.execute(db);

    // Improve lookups of listings associated with locations
    await sql`
        CREATE INDEX listings_location_id_idx
        ON listings (location_id)
    `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
    await sql`
        DROP INDEX IF EXISTS listings_location_id_idx
    `.execute(db);

    await sql`
        DROP INDEX IF EXISTS campus_locations_geography_idx
    `.execute(db);

    // Keep PostGIS installed to avoid affecting other features
}
