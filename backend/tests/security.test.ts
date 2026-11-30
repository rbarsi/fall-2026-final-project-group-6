import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { db } from "../src/db/database.js";
import { sessionPool, sessionStore } from "../src/session.js";

// Each test file gets its own copy of the app, so these rate limit
// counters start at zero and do not affect the other test files.
const uniqueId = randomUUID();
const password = "TestPassword123!";
const victim = { name: `victim-${uniqueId}`, email: `victim-${uniqueId}@example.com`, password };
const bystander = { name: `bystander-${uniqueId}`, email: `bystander-${uniqueId}@example.com`, password };

beforeAll(async () => {
  for (const user of [victim, bystander]) {
    const signup = await request(app).post("/api/auth/signup").send(user);
    expect(signup.status).toBe(201);
  }
});

afterAll(async () => {
  try {
    await sql`DELETE FROM users WHERE email IN (${victim.email}, ${bystander.email})`.execute(db);
  } finally {
    sessionStore.close();
    await Promise.all([sessionPool.end(), db.destroy()]);
  }
});

describe("Security headers", () => {
  it("does not reveal that the server runs Express", async () => {
    const response = await request(app).get("/api/health");
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });

  it("sends browser security headers", async () => {
    const response = await request(app).get("/api/health");
    expect(response.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers["strict-transport-security"]).toBeDefined();
  });
});

describe("Cross-site request protection", () => {
  it("rejects a request that changes data from another website", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .set("Origin", "https://evil.example");
    expect(response.status).toBe(403);
  });

  it("rejects a request from an unknown origin such as a sandboxed page", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .set("Origin", "null");
    expect(response.status).toBe(403);
  });

  it("allows a request from the site itself", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .set("Host", "campus-lost-found.example")
      .set("Origin", "https://campus-lost-found.example");
    expect(response.status).toBe(200);
  });

  it("allows the local Vite development server", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .set("Origin", "http://localhost:5173");
    expect(response.status).toBe(200);
  });

  it("allows reading data from another website (CORS still limits what it can see)", async () => {
    const response = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example");
    expect(response.status).toBe(200);
  });
});

describe("Login rate limiting", () => {
  it("blocks an account after 10 failed logins and still lets other students log in", async () => {
    for (let attempt = 1; attempt <= 10; attempt++) {
      const response = await request(app)
        .post("/api/auth/login")
        .send({ email: victim.email, password: "WrongPassword123!" });
      expect(response.status).toBe(401);
    }

    const blocked = await request(app)
      .post("/api/auth/login")
      .send({ email: victim.email, password: "WrongPassword123!" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/too many failed login attempts/i);
    expect(blocked.headers["retry-after"]).toBeDefined();

    // Even the correct password is blocked until the 15 minutes are up
    const correctPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: victim.email, password });
    expect(correctPassword.status).toBe(429);

    // A different account from the same address is not affected
    const otherStudent = await request(app)
      .post("/api/auth/login")
      .send({ email: bystander.email, password });
    expect(otherStudent.status).toBe(200);
  });

  it("does not count successful logins", async () => {
    for (let attempt = 1; attempt <= 12; attempt++) {
      const response = await request(app)
        .post("/api/auth/login")
        .send({ email: bystander.email, password });
      expect(response.status).toBe(200);
    }
  });

  it("treats different capitalization of an email as the same account", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: victim.email.toUpperCase(), password: "WrongPassword123!" });
    expect(response.status).toBe(429);
  });
});

describe("Sign-up rate limiting", () => {
  it("blocks sign-up after 50 attempts in an hour from one address", async () => {
    // Two sign-ups already happened in beforeAll
    for (let attempt = 3; attempt <= 50; attempt++) {
      const response = await request(app).post("/api/auth/signup").send({});
      expect(response.status).toBe(400);
    }

    const blocked = await request(app).post("/api/auth/signup").send({});
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/too many sign-up attempts/i);
  });
});
