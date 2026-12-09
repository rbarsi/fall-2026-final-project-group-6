# Find My Item! (Campus Lost and Found)

Group 6 final project, built with TypeScript.

**Find My Item!** is the release name for **Campus Lost and Found**, a mobile-friendly website that helps UNC Charlotte students find lost belongings and return items they have found on campus.

**Live site:** https://fall-2026-final-project-group-6.onrender.com

The site runs on a free hosting plan, so the first visit after about 15 minutes without traffic can take up to a minute to load.

## Project overview

Students often lose personal items such as keys, wallets, water bottles, and electronics. Today they rely on social media, group chats, or word of mouth to find them.

Our goal is one central website where students can post lost or found items, search existing listings, and communicate privately to arrange the return of belongings.

This project is a student-built prototype and is not an official UNC Charlotte service.

## Features

- Sign up, log in, and log out (passwords are hashed; sessions are stored in Postgres)
- View, edit, and delete your own account
- Post lost or found items with a category, campus location, date, and an optional photo
- Browse all listings or view a single listing
- Search listing titles and descriptions by keyword, with the best matches first
- Filter listings by lost or found, category, location, and date range on the **Search Listings** page
- See, edit, and delete your own listings on the **My Listings** page (other users cannot change them)
- Mark a listing as reunited; it shows the date it was reunited
- Comment on listings, and edit or delete your own comments
- Works on phones: the navigation folds into a **Menu** button on small screens

## Local development

Requirements: Node.js 22.12 or newer and Docker Compose. Run commands from the repository root.

```bash
npm install
cp backend/.env.example backend/.env
# Open backend/.env and set SESSION_SECRET to any long random string
docker compose up -d
npm run db:migrate --workspace backend
npm run dev:backend
```

In a second terminal:

```bash
npm run dev:frontend
```

Open the URL printed by Vite (normally http://localhost:5173). To check that the backend and database are running, open http://localhost:5173/api/health/database. The backend runs on port 3000. Postgres uses host port 5433 to avoid conflicting with earlier class databases. These database credentials are for local development only.

The Vite development proxy forwards `/api` requests to Express, so frontend code should call `/api/...` rather than `http://localhost:3000`. In production, Express serves the frontend and the API from the same address (see [Deployment](#deployment)).

### Database migrations

Run `npm run db:migrate --workspace backend` again whenever you pull new migrations.

Migrations run in alphabetical order of their file names. Never edit or rename a migration after it is merged; add a new one instead.

Older local databases may still have a `price` column; the `zzzzzzzz_remove_listing_price` migration removes it.

If `db:migrate` fails because of corrupted or out-of-order migrations (for example, you ran a migration from a branch before another migration was merged into `main`), reset your local database once (this erases local data):

```bash
docker compose down -v
docker compose up -d
npm run db:migrate --workspace backend
```

Stop the database with `docker compose stop`. This preserves local data. Keep `.env` private; commit only `.env.example`.

## API

| Method | Route | Login required |
|---|---|---|
| GET | `/api/health`, `/api/health/database` | No |
| POST | `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout` | No |
| GET | `/api/auth/me` | Yes |
| GET / PUT / DELETE | `/api/profile` | Yes (your own account) |
| GET | `/api/listings`, `/api/listings/:id` | No |
| GET | `/api/listings/user/mine` | Yes (your own listings) |
| POST | `/api/listings` | Yes |
| PUT / DELETE | `/api/listings/:id` | Yes (owner only) |
| GET | `/api/locations` | No |
| GET | `/api/comments/listing/:listingId` | No |
| POST | `/api/comments` | Yes |
| PUT / DELETE | `/api/comments/:id` | Yes (author only) |
| GET | `/api/users/:id` | No (returns only `id` and `username`) |

Creating a listing requires `title`, `description`, `category`, `status` (`lost` or `found`), `location_id`, and `listing_date` (`YYYY-MM-DD`).

When editing a listing, `status` can be `lost`, `found`, or `reunited`. Changing it to `reunited` records today's date in `reunited_on`; changing it back clears it.

Creating a comment requires `content` (up to 2,000 characters) and `listing_id`. The author is always the logged-in user.

`location_id` must be one of the campus locations from `/api/locations`. Listings include the location's name in `location` and its `latitude` and `longitude` (these are `null` for listings created before campus locations were added).

### Search

`GET /api/listings?q=water bottle` returns only listings whose title or description match, best matches first. It uses Postgres full-text search: a `search_vector` column (kept up to date by Postgres) with a GIN index. Words in the title count more than words in the description, and different forms of a word match (`keys` finds `key`). Users can type phrases in quotes, `or`, and `-word` to exclude a word. Without `q`, all listings are returned. Searches longer than 200 characters return 400.

The **Search Listings** page (`/search`) loads all listings and filters them in the browser by text, lost or found, category, location, and date range.

`/api/health` checks Express; `/api/health/database` checks Postgres.

## Checks

```bash
npm run typecheck
npm run build
```

## Backend tests

Tests use a separate Postgres database named `campus_lost_found_test`. The tests clear its tables, so never point them at your development database.

With the local database running, create the test database once:

```bash
sudo docker compose exec db createdb -U postgres campus_lost_found_test
```

Run migrations and tests from the repository root:

```bash
export TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5433/campus_lost_found_test"
DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate --workspace backend
npm test --workspace backend
```

GitHub Actions runs two checks on pushes and pull requests:

- **Backend Tests:** TypeScript checks, migrations, tests, and the build, using a temporary Postgres database
- **Frontend Build:** TypeScript checks and the Vite build, which catch missing files and broken imports in the React app

## UI mockups

- [UI mockup PDF](docs/ui/Campus_Lost_and_Found_UI_Mockups.pdf)
- [Editable Figma mockups](https://www.figma.com/design/j8zK1GFZyarZG81fkDPPL4)

The mockups use "Campus Lost and Found" as the working product name.

## Deployment

In production (`NODE_ENV=production`), one Express server serves both the API and the built React app, so the frontend's `/api/...` calls work without the Vite proxy. Local development is unchanged.

```bash
npm run build   # builds backend/dist and frontend/dist
npm start       # runs migrations, then starts the server
```

Production needs `DATABASE_URL`, `SESSION_SECRET`, and `NODE_ENV=production`. The host's `PORT` is used automatically.

The [live site](https://fall-2026-final-project-group-6.onrender.com) is hosted on Render as one Web Service with a Render Postgres database:

- **Build command:** `npm ci --include=dev && npm run build`
- **Start command:** `npm start`
- **Health check path:** `/api/health/database`
- **Environment variables:** `DATABASE_URL` (the database's internal URL), `SESSION_SECRET`, `NODE_ENV=production`, `NODE_VERSION=22`, and the photo storage variables below

### Photo storage on Render

Listing photos are stored in a private [Backblaze B2](https://www.backblaze.com/cloud-storage) bucket (free plan, S3-compatible). The app reads and writes it through the backend, so the browser never talks to B2 and the Content-Security-Policy needs no change. Render needs these environment variables:

| Variable | Value |
|---|---|
| `S3_ENDPOINT` | The bucket's endpoint **with `https://`**, e.g. `https://s3.us-east-005.backblazeb2.com` |
| `S3_REGION` | The region in the endpoint, e.g. `us-east-005` |
| `S3_BUCKET` | The bucket name |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | A B2 application key limited to that bucket, with read and write access |
| `S3_FORCE_PATH_STYLE` | `true` |
| `AWS_REQUEST_CHECKSUM_CALCULATION`, `AWS_RESPONSE_CHECKSUM_VALIDATION` | `WHEN_REQUIRED` (skips extra checksum headers that some S3-compatible services reject) |

Never commit these keys. If a photo upload fails, Render's logs show a `Photo upload failed:` line with the reason. Browsers keep each photo for a day, which keeps downloads under B2's free daily limit.

Render deploys `main` automatically after each merge. Because `npm start` runs migrations first, a migration that fails stops the deploy, and the previous version keeps running. Never rename or edit a merged migration.

## Security

- Logins are rate limited: after 10 failed attempts for the same email, more attempts from that address get 429 for 15 minutes. Sign-ups are limited to 50 per hour per address.
- Requests that change data (`POST`, `PUT`, `DELETE`) from another website are rejected with 403.
- Security headers (Content-Security-Policy and others) are added with `helmet`. Any new outside service, such as maps or image hosting, must be allowed in the Content-Security-Policy.

See the [security review](docs/security-review.md) for what was checked and the results.

## Releases

Releases are published as **Find My Item!** on the [Releases page](https://github.com/rbarsi/fall-2026-final-project-group-6/releases). Tags use the `V0.x.y` format.

## Listing Photo Uploads

Users can optionally attach one photo when creating a lost
or found listing.

- Supported formats: JPEG, PNG and WebP.
- Maximum file size: 5 MB (5,242,880 bytes).
- Image types and file sizes are validated on the backend.
- Images are stored in S3-compatible object storage.
- PostgreSQL stores the image reference.
- Storage credentials remain on the backend.
- Failed uploads display an error message.
- Photos appear on Browse, Search Listings, My Listings,
  and Listing Details pages.

### Local Object Storage

SeaweedFS provides S3-compatible object storage for local
development.

Start the database and object storage using:

    docker compose up -d

The local S3 endpoint is http://127.0.0.1:8333.
The storage bucket is listing-photos.

Storage environment variables are documented in
backend/.env.example.

### Photo API

- POST /api/listings accepts multipart/form-data with an
  optional photo field. Existing JSON requests are supported.
- GET /api/listings/:id/photo retrieves the listing photo.

- GET /api/listings/:id/photo retrieves the listing photo.

Production uses Backblaze B2; see [Photo storage on Render](#photo-storage-on-render).

### Location-Based Search

- Users can select a campus location and a search radius.
- Search radiuses range from 100 to 10,000 feet.
- Results are filtered by geographic distance and ordered
  from nearest to farthest.
- Distances are displayed in feet.
- Location-based search works alongside keyword, category,
  status, and date filters.
- PostgreSQL uses PostGIS and a GiST spatial index for
  geographic queries.
- Backend tests cover distance ordering, radius boundaries,
  invalid parameters, and combined keyword searches.
