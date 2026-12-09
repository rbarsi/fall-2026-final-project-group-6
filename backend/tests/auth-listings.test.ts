
import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll
} from "vitest";

import request from "supertest";
import pg from "pg";
import type { Express } from "express";
import type { Kysely } from "kysely";

let app: Express;
let pool: pg.Pool;
let database: Kysely<any>;
let sessionPool: pg.Pool;

// Test account
const testUser = {
  name: "Test Student",
  email: "teststudent@example.com",
  password: "password123"
};

// Test listing
const testListing = {
  title: "Lost Water Bottle",
  description: "Black bottle with stickers",
  category: "Water Bottles",
  status: "lost",
  // Set to the Atkins Library campus location in beforeAll
  location_id: 0,
  listing_date: "2026-11-02"
};

// Run once before testing
beforeAll(async () => {
  const testUrl = process.env.TEST_DATABASE_URL;

  // Require a separate test database
  if (!testUrl) {
    throw new Error("TEST_DATABASE_URL is missing");
  }

  const databaseName = new URL(testUrl).pathname;

  if (databaseName !== "/campus_lost_found_test") {
    throw new Error("Tests must use campus_lost_found_test");
  }

  // Configure the environment BEFORE loading the app
  process.env.DATABASE_URL = testUrl;
  process.env.SESSION_SECRET =
    "this-is-only-a-test-session-secret";
  process.env.NODE_ENV = "test";

  // Import after the environment is configured
 const appModule = await import("../src/app.js");
const dbModule = await import("../src/db/database.js");
const sessionModule = await import("../src/session.js");

  app = appModule.app;
  database = dbModule.db;
  sessionPool = sessionModule.sessionPool;

  // Database connection for checking test records
  pool = new pg.Pool({
    connectionString: testUrl
  });

  // Campus locations come from a migration, so look up the test location's ID
  const atkins = await pool.query(
    "SELECT id FROM campus_locations WHERE name = $1",
    ["Atkins Library"]
  );

  testListing.location_id = atkins.rows[0].id;
});

// Clean test data before every test
beforeEach(async () => {
  await pool.query(
    "TRUNCATE TABLE users, listings, comments RESTART IDENTITY CASCADE"
  );
});

// Clean up after all tests
afterAll(async () => {
  if (pool) {
    await pool.query(
      "TRUNCATE TABLE users, listings, comments RESTART IDENTITY CASCADE"
    );
    await pool.end();
  }

  if (database) {
    await database.destroy();
  }

  if (sessionPool) {
    await sessionPool.end();
  }
});

// SIGNUP TESTS

describe("Signup API", () => {

  it("creates a new user", async () => {
    const response = await request(app)
      .post("/api/auth/signup")
      .send(testUser);

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe(testUser.email);

    // Password should not appear in the response
    expect(response.body.user.password).toBeUndefined();
    expect(response.body.user.password_hash).toBeUndefined();
  });

  it("rejects missing fields", async () => {
    const response = await request(app)
      .post("/api/auth/signup")
      .send({
        email: "missing@example.com"
      });

    expect(response.status).toBe(400);
  });

  it("rejects duplicate emails", async () => {
    // Create the first account
    const first = await request(app)
      .post("/api/auth/signup")
      .send(testUser);

    expect(first.status).toBe(201);

    // Try the same email again
    const response = await request(app)
      .post("/api/auth/signup")
      .send({
        name: "Another Student",
        email: testUser.email,
        password: "anotherpassword123"
      });

    expect(response.status).toBe(409);
  });

  it("stores hashed passwords", async () => {
    const response = await request(app)
      .post("/api/auth/signup")
      .send(testUser);

    expect(response.status).toBe(201);

    // Read the saved password hash
    const result = await pool.query(
      "SELECT password_hash FROM users WHERE email = $1",
      [testUser.email]
    );

    const savedHash = result.rows[0].password_hash;

    // The saved value must not be the original password
    expect(savedHash).not.toBe(testUser.password);

    // Check bcrypt hash format
    expect(savedHash).toMatch(/^\$2[aby]\$/);
  });
});

// LOGIN AND SESSION TESTS

describe("Login API", () => {

  it("logs in with correct credentials", async () => {
    await request(app)
      .post("/api/auth/signup")
      .send(testUser);

    const response = await request(app)
      .post("/api/auth/login")
      .send({
        email: testUser.email,
        password: testUser.password
      });

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Login successful");
    expect(response.headers["set-cookie"]).toBeDefined();
  });

  it("rejects an incorrect password", async () => {
    await request(app)
      .post("/api/auth/signup")
      .send(testUser);

    const response = await request(app)
      .post("/api/auth/login")
      .send({
        email: testUser.email,
        password: "wrongpassword"
      });

    expect(response.status).toBe(401);
  });

  it("rejects an unknown email", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({
        email: "unknown@example.com",
        password: "password123"
      });

    expect(response.status).toBe(401);
  });

  it("keeps the user logged in across requests", async () => {
    await request(app)
      .post("/api/auth/signup")
      .send(testUser);

    // Agent automatically remembers session cookies
    const agent = request.agent(app);

    const login = await agent
      .post("/api/auth/login")
      .send({
        email: testUser.email,
        password: testUser.password
      });

    expect(login.status).toBe(200);

    // Use the same session for another request
    const response = await agent.get("/api/auth/me");

    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(testUser.email);
  });

  it("ends the session after logout", async () => {
    await request(app)
      .post("/api/auth/signup")
      .send(testUser);

    const agent = request.agent(app);

    await agent.post("/api/auth/login").send({
      email: testUser.email,
      password: testUser.password
    });

    const logout = await agent.post("/api/auth/logout");

    expect(logout.status).toBe(200);

    // The old session should no longer work
    const response = await agent.get("/api/auth/me");

    expect(response.status).toBe(401);
  });
});

// Sign up and log in, returning an agent that keeps the session
async function loginAs(user: typeof testUser) {
  await request(app).post("/api/auth/signup").send(user);

  const agent = request.agent(app);

  await agent.post("/api/auth/login").send({
    email: user.email,
    password: user.password
  });

  return agent;
}

// LISTINGS API TESTS

describe("Listings API", () => {

  it("rejects listing creation without login", async () => {
    const response = await request(app)
      .post("/api/listings")
      .send(testListing);

    expect(response.status).toBe(401);
  });

    it("keeps the original reunited_on date when editing an already-reunited listing", async () => {
    const agent = await loginAs(testUser);
    const created = await agent.post("/api/listings").send(testListing);

    // MARK as reunited
    await agent
      .put(`/api/listings/${created.body.id}`)
      .send({ status: "reunited" });

    // Backdates reunited_on directly to test simulation of previous dates
    await pool.query(
      "UPDATE listings SET reunited_on = $1 where id = $2",
      ["2026-11-01", created.body.id]
    );

    // EDIT title during status "reunited" is still being sent
    const editRes = await agent
      .put(`/api/listings/${created.body.id}`)
      .send({ title: "Updated Title", status: "reunited" });

    expect(editRes.status).toBe(200);

    const response = await request(app).get(`/api/listings/${created.body.id}`);
    expect(response.body.title).toBe("Updated Title");
    expect(response.body.reunited_on.slice(0, 10)).toBe("2026-11-01");
  })

  it("creates a listing when logged in", async () => {
    // Create account
    await request(app)
      .post("/api/auth/signup")
      .send(testUser);

    // Log in and remember the session
    const agent = request.agent(app);

    const login = await agent
      .post("/api/auth/login")
      .send({
        email: testUser.email,
        password: testUser.password
      });

    expect(login.status).toBe(200);

    // Create listing
    const response = await agent
      .post("/api/listings")
      .send(testListing);

    expect(response.status).toBe(201);
    expect(response.body.title).toBe("Lost Water Bottle");
    expect(response.body.location).toBe("Atkins Library");
    expect(response.body.status).toBe("lost");

    // Check creator association
    expect(response.body.user_id).toBe(login.body.user.id);
  });

  it("retrieves all listings", async () => {
    const response = await request(app)
      .get("/api/listings");

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
  });

  it("retrieves a listing by ID", async () => {
    // Create a test user
    await request(app)
      .post("/api/auth/signup")
      .send(testUser);

    const agent = request.agent(app);

    await agent.post("/api/auth/login").send({
      email: testUser.email,
      password: testUser.password
    });

    // Create a listing to retrieve
    const created = await agent
      .post("/api/listings")
      .send(testListing);

    expect(created.status).toBe(201);

    const listingId = created.body.id;

    // Retrieve the same listing
    const response = await request(app)
      .get(`/api/listings/${listingId}`);

    expect(response.status).toBe(200);
    expect(response.body.id).toBe(listingId);
    expect(response.body.title).toBe("Lost Water Bottle");
  });

  it("returns 400 for an invalid listing ID", async () => {
    const response = await request(app)
      .get("/api/listings/abc");

    expect(response.status).toBe(400);
  });

  it("returns 404 for a missing listing", async () => {
    const response = await request(app)
      .get("/api/listings/999999");

    expect(response.status).toBe(404);
  });

  it("rejects missing listing information", async () => {
    await request(app)
      .post("/api/auth/signup")
      .send(testUser);

    const agent = request.agent(app);

    await agent.post("/api/auth/login").send({
      email: testUser.email,
      password: testUser.password
    });

    // Missing category, location, date, and status
    const response = await agent
      .post("/api/listings")
      .send({
        title: "Lost Keys",
        description: "Lost near the library"
      });

    expect(response.status).toBe(400);
  });
});

// CAMPUS LOCATION TESTS

describe("Campus locations", () => {

  it("sets reunited_on to today when updating status to 'Reunited'", async () => {
    const agent = await loginAs(testUser);
    const created = await agent.post("/api/listings").send(testListing)
    
    expect(created.status).toBe(201);
    
    const update = await agent
        .put(`/api/listings/${created.body.id}`)
        .send({ status: "Reunited" });
      
    expect(update.status).toBe(200);
  
    const response = await request(app)
          .get(`/api/listings/${created.body.id}`);
        
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("reunited");
    
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const expectedDate = `${year}-${month}-${day}`;
  
    expect(response.body.reunited_on.slice(0, 10)).toBe(expectedDate);
  });

  it("lists campus locations with coordinates", async () => {
    const response = await request(app).get("/api/locations");

    expect(response.status).toBe(200);
    expect(response.body.length).toBeGreaterThan(0);

    const atkins = response.body.find(
      (location: { name: string }) => location.name === "Atkins Library"
    );

    expect(atkins.id).toBe(testListing.location_id);
    expect(typeof atkins.latitude).toBe("number");
    expect(typeof atkins.longitude).toBe("number");
  });

  it("saves the chosen location and its coordinates", async () => {
    const agent = await loginAs(testUser);

    const created = await agent.post("/api/listings").send(testListing);

    expect(created.status).toBe(201);
    expect(created.body.location_id).toBe(testListing.location_id);
    expect(created.body.location).toBe("Atkins Library");
    expect(typeof created.body.latitude).toBe("number");

    // The location is still there when the listing is loaded again
    const response = await request(app)
      .get(`/api/listings/${created.body.id}`);

    expect(response.status).toBe(200);
    expect(response.body.location).toBe("Atkins Library");
    expect(response.body.latitude).toBe(created.body.latitude);
    expect(response.body.longitude).toBe(created.body.longitude);
  });

  it("rejects a location that does not exist", async () => {
    const agent = await loginAs(testUser);

    const unknown = await agent
      .post("/api/listings")
      .send({ ...testListing, location_id: 999999 });

    expect(unknown.status).toBe(400);

    const notANumber = await agent
      .post("/api/listings")
      .send({ ...testListing, location_id: "abc" });

    expect(notANumber.status).toBe(400);
  });

  it("lets the owner change the location", async () => {
    const agent = await loginAs(testUser);

    const created = await agent.post("/api/listings").send(testListing);

    const locations = await request(app).get("/api/locations");
    const other = locations.body.find(
      (location: { id: number }) => location.id !== testListing.location_id
    );

    const update = await agent
      .put(`/api/listings/${created.body.id}`)
      .send({ location_id: other.id });

    expect(update.status).toBe(200);

    const response = await request(app)
      .get(`/api/listings/${created.body.id}`);

    expect(response.body.location_id).toBe(other.id);
    expect(response.body.location).toBe(other.name);
    expect(response.body.latitude).toBe(other.latitude);
  });

  it("rejects changing to an invalid location", async () => {
    const agent = await loginAs(testUser);

    const created = await agent.post("/api/listings").send(testListing);

    const response = await agent
      .put(`/api/listings/${created.body.id}`)
      .send({ location_id: 999999 });

    expect(response.status).toBe(400);
  });

  it("does not let another user change the location", async () => {
    const owner = await loginAs(testUser);
    const created = await owner.post("/api/listings").send(testListing);

    const stranger = await loginAs({
      name: "Other Student",
      email: "otherstudent@example.com",
      password: "password123"
    });

    const response = await stranger
      .put(`/api/listings/${created.body.id}`)
      .send({ location_id: testListing.location_id });

    expect(response.status).toBe(403);
  });

  //Testing delete permisions
  describe("DELETE /api/listings/:id permissions", () => {
    it ("SHOULD FORBID user from deleting someone else's listing", async () => {
      const owner = await loginAs(testUser);
      const created = await owner.post("/api/listings").send(testListing);
      
      const stranger = await loginAs({
        name: "Second Student",
        email: "SecondStudent@gmail.com",
        password: "password897"
      });

      const response = await stranger.delete(`/api/listings/${created.body.id}`);

      expect(response.status).toBe(403);
    });

    it ("SHOULD SUCCESSFULLY delete  auser's OWN listing", async () => {
      const owner = await loginAs(testUser);
      const created = await owner.post("/api/listings").send(testListing);

      const response = await owner.delete(`/api/listings/${created.body.id}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });
});

// KEYWORD SEARCH TESTS

// Post the three listings the search tests look for
async function createSearchListings() {
  const agent = await loginAs(testUser);

  // "bottle" is in the title
  await agent.post("/api/listings").send(testListing);

  // "bottle" is only in the description
  await agent.post("/api/listings").send({
    ...testListing,
    title: "Blue Backpack",
    description: "Has a water bottle in the side pocket",
    category: "Bags"
  });

  // No "bottle" at all
  await agent.post("/api/listings").send({
    ...testListing,
    title: "Car Keys",
    description: "Toyota key on a red lanyard",
    category: "Keys",
    status: "found"
  });
}

function titlesOf(response: { body: { title: string }[] }) {
  return response.body.map((listing) => listing.title);
}

describe("Keyword search", () => {

  it("finds listings by words in the title or description", async () => {
    await createSearchListings();

    const response = await request(app)
      .get("/api/listings")
      .query({ q: "bottle" });

    expect(response.status).toBe(200);
    expect(titlesOf(response)).toHaveLength(2);
    expect(titlesOf(response)).toContain("Lost Water Bottle");
    expect(titlesOf(response)).toContain("Blue Backpack");
  });

  it("ranks title matches above description matches", async () => {
    await createSearchListings();

    const response = await request(app)
      .get("/api/listings")
      .query({ q: "bottle" });

    expect(titlesOf(response)).toEqual(["Lost Water Bottle", "Blue Backpack"]);
  });

  it("matches other forms of a word", async () => {
    await createSearchListings();

    // "keys" should find "key" and "Keys"
    const response = await request(app)
      .get("/api/listings")
      .query({ q: "keys" });

    expect(titlesOf(response)).toEqual(["Car Keys"]);
  });

  it("returns an empty list when nothing matches", async () => {
    await createSearchListings();

    const response = await request(app)
      .get("/api/listings")
      .query({ q: "umbrella" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("returns every listing when the search is empty", async () => {
    await createSearchListings();

    const response = await request(app)
      .get("/api/listings")
      .query({ q: "   " });

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(3);
  });

  it("handles unusual search text without errors", async () => {
    await createSearchListings();

    const response = await request(app)
      .get("/api/listings")
      .query({ q: "\"water & | ! ( bottle" });

    expect(response.status).toBe(200);
  });

  it("rejects searches that are too long", async () => {
    const response = await request(app)
      .get("/api/listings")
      .query({ q: "a".repeat(201) });

    expect(response.status).toBe(400);
  });

  it("does not include the search column in responses", async () => {
    await createSearchListings();

    const response = await request(app)
      .get("/api/listings")
      .query({ q: "bottle" });

    expect(response.body[0].search_vector).toBeUndefined();
  });
});

// LOCATION RADIUS SEARCH TESTS

async function createRadiusListings() {
  const agent = await loginAs(testUser);

  // Create listings in reverse distance order.
  const locations = [
    {
      name: "EPIC Building",
      title: "Lost Laptop"
    },
    {
      name: "Cone University Center",
      title: "Lost Keys"
    },
    {
      name: "Atkins Library",
      title: "Lost Backpack"
    }
  ];

  for (const location of locations) {
    const result = await pool.query(
      "SELECT id FROM campus_locations WHERE name = $1",
      [location.name]
    );

    expect(result.rows).toHaveLength(1);

    const response = await agent
      .post("/api/listings")
      .send({
        ...testListing,
        title: location.title,
        description: "Missing student item",
        location_id: result.rows[0].id
      });

    expect(response.status).toBe(201);
  }
}

describe("Location radius search", () => {

  it("orders listings from nearest to farthest", async () => {
    await createRadiusListings();

    const response = await request(app)
      .get("/api/listings")
      .query({
        nearLocationId: testListing.location_id,
        radiusMeters: 2000
      });

    expect(response.status).toBe(200);

    expect(titlesOf(response)).toEqual([
      "Lost Backpack",
      "Lost Keys",
      "Lost Laptop"
    ]);

    const distances = response.body.map(
      (listing: { distance_meters: number }) =>
        listing.distance_meters
    );

    expect(distances[0]).toBeCloseTo(0);
    expect(distances[1]).toBeGreaterThan(distances[0]);
    expect(distances[2]).toBeGreaterThan(distances[1]);
  });

  it("excludes listings outside the selected radius", async () => {
    await createRadiusListings();

    const response = await request(app)
      .get("/api/listings")
      .query({
        nearLocationId: testListing.location_id,
        radiusMeters: 250
      });

    expect(response.status).toBe(200);

    expect(titlesOf(response)).toEqual([
      "Lost Backpack",
      "Lost Keys"
    ]);

    expect(titlesOf(response)).not.toContain("Lost Laptop");

    for (const listing of response.body) {
      expect(listing.distance_meters).toBeLessThanOrEqual(250);
    }
  });

  it("includes listings on the radius boundary", async () => {
    await createRadiusListings();

    // Calculate the actual distance between the two locations.
    const result = await pool.query(
      `SELECT ST_Distance(
        ST_SetSRID(
          ST_MakePoint(a.longitude, a.latitude), 4326
        )::geography,
        ST_SetSRID(
          ST_MakePoint(b.longitude, b.latitude), 4326
        )::geography
      ) AS distance
      FROM campus_locations a
      CROSS JOIN campus_locations b
      WHERE a.name = $1 AND b.name = $2`,
      ["Atkins Library", "Cone University Center"]
    );

    const boundary = Number(result.rows[0].distance);

    expect(boundary).toBeGreaterThan(0);

    // Exactly at the calculated boundary.
    const onBoundary = await request(app)
      .get("/api/listings")
      .query({
        nearLocationId: testListing.location_id,
        radiusMeters: boundary
      });

    expect(onBoundary.status).toBe(200);
    expect(titlesOf(onBoundary)).toContain("Lost Keys");

    // Just outside the selected radius.
    const outside = await request(app)
      .get("/api/listings")
      .query({
        nearLocationId: testListing.location_id,
        radiusMeters: boundary - 0.01
      });

    expect(outside.status).toBe(200);
    expect(titlesOf(outside)).not.toContain("Lost Keys");

    // Just inside the selected radius.
    const inside = await request(app)
      .get("/api/listings")
      .query({
        nearLocationId: testListing.location_id,
        radiusMeters: boundary + 0.01
      });

    expect(inside.status).toBe(200);
    expect(titlesOf(inside)).toContain("Lost Keys");
  });

  it("combines keyword search with radius search", async () => {
    await createRadiusListings();

    const response = await request(app)
      .get("/api/listings")
      .query({
        q: "keys",
        nearLocationId: testListing.location_id,
        radiusMeters: 250
      });

    expect(response.status).toBe(200);
    expect(titlesOf(response)).toEqual(["Lost Keys"]);
  });

  it("excludes listings without campus coordinates", async () => {
    await createRadiusListings();

    await pool.query(
      "UPDATE listings SET location_id = NULL WHERE title = $1",
      ["Lost Keys"]
    );

    const response = await request(app)
      .get("/api/listings")
      .query({
        nearLocationId: testListing.location_id,
        radiusMeters: 2000
      });

    expect(response.status).toBe(200);
    expect(titlesOf(response)).not.toContain("Lost Keys");
  });

  it("preserves regular searches without a radius", async () => {
    await createRadiusListings();

    const response = await request(app)
      .get("/api/listings");

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(3);
    expect(response.body[0].distance_meters).toBeUndefined();
  });

  it.each([
    { radiusMeters: 250 },
    { nearLocationId: 1 },
    { nearLocationId: 999999, radiusMeters: 250 },
    { nearLocationId: "abc", radiusMeters: 250 },
    { nearLocationId: 1, radiusMeters: 0 },
    { nearLocationId: 1, radiusMeters: -100 },
    { nearLocationId: 1, radiusMeters: 5001 },
    { nearLocationId: 1, radiusMeters: "abc" }
  ])("rejects invalid radius parameters: %j", async (params) => {
    const response = await request(app)
      .get("/api/listings")
      .query(params);

    expect(response.status).toBe(400);
  });

});
