import { Kysely } from "kysely";

export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .alterTable("listings")
        .addColumn("photo_key", "varchar(255)")
        .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema
        .alterTable("listings")
        .dropColumn("photo_key")
        .execute();
}