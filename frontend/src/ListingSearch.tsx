
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ListingPhoto } from "./Components/ListingPhoto";

type Listing = {
  id: number;
  title: string;
  description: string;
  status: string;
  category: string;
  location: string | null;
  listing_date: string | null;
  photo_key?: string | null;
  distance_meters?: number;
};

type CampusLocation = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
};

export function ListingSearch() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [allListings, setAllListings] = useState<Listing[]>([]);
  const [filterOptionsError, setFilterOptionsError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [campusLocations, setCampusLocations] = useState<CampusLocation[]>([]);
  const [campusLocationsError, setCampusLocationsError] = useState("");
  const [nearLocationId, setNearLocationId] = useState("");
  const [radiusFeet, setRadiusFeet] = useState("1000");

  // Keep results from a previous radius from appearing under a new radius.
  const radiusKey = nearLocationId ? `${nearLocationId}:${radiusFeet}` : "";
  const [loadedRadiusKey, setLoadedRadiusKey] = useState("");

  // Load available campus locations.
  useEffect(() => {
    const controller = new AbortController();

    async function loadCampusLocations() {
      try {
        const response = await fetch("/api/locations", {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Could not load campus locations.");
        }

        const data: unknown = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Invalid campus locations response.");
        }

        if (!controller.signal.aborted) {
          setCampusLocations(data as CampusLocation[]);
          setCampusLocationsError("");
        }
      } catch {
        if (!controller.signal.aborted) {
          setCampusLocationsError("Could not load campus locations.");
        }
      }
    }

    void loadCampusLocations();
    return () => controller.abort();
  }, []);

  // Load all listings separately for stable filter options.
  useEffect(() => {
    const controller = new AbortController();

    async function loadFilterOptions() {
      try {
        const response = await fetch("/api/listings", {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Could not load filter options.");
        }

        const data: unknown = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Invalid filter options response.");
        }

        if (!controller.signal.aborted) {
          setAllListings(data as Listing[]);
          setFilterOptionsError("");
        }
      } catch {
        if (!controller.signal.aborted) {
          setFilterOptionsError(
            "Could not load category and location options."
          );
        }
      }
    }

    void loadFilterOptions();

    return () => controller.abort();
  }, []);

  // Fetch ranked search results from the backend.
  useEffect(() => {
    const controller = new AbortController();

    // Debounce searches to avoid excessive API requests.
    const timeout = setTimeout(() => {
      async function loadListings() {
        setError("");

        try {
          const query = search.trim();

          const params = new URLSearchParams();

          if (query) {
            params.set("q", query);
          }

          if (nearLocationId) {
            params.set("nearLocationId", nearLocationId);
            // PostGIS uses meters; the search interface uses feet.
            params.set("radiusMeters", (Number(radiusFeet) * 0.3048).toFixed(4));
          }

          const url = params.toString()
            ? `/api/listings?${params.toString()}`
            : "/api/listings";

          const response = await fetch(url, {
            signal: controller.signal,
          });

          if (!response.ok) {
            if (
              response.status === 400 &&
              query.length > 200
            ) {
              throw new Error(
                "Search must be 200 characters or fewer."
              );
            }

            throw new Error("Could not load listings.");
          }

          const data: unknown = await response.json();

          if (!Array.isArray(data)) {
            throw new Error("Invalid listings response.");
          }

          if (!controller.signal.aborted) {
            setListings(data as Listing[]);
          }
        } catch (err) {
          if (!controller.signal.aborted) {
            setError(
              err instanceof Error
                ? err.message
                : "Loading failed."
            );
          }
        } finally {
          if (!controller.signal.aborted) {
            setLoadedRadiusKey(radiusKey);
            setLoading(false);
          }
        }
      }

      void loadListings();
    }, search.trim() ? 300 : 0);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [search, nearLocationId, radiusFeet, radiusKey]);

  // Category options come from ALL listings.
  const categories = useMemo(
    () =>
      [...new Set(allListings.map((item) => item.category))]
        .filter(Boolean)
        .sort(),
    [allListings]
  );

  // Location options remain available during searches.
  const locations = useMemo(
    () =>
      [...new Set(allListings.map((item) => item.location))]
        .filter((value): value is string => Boolean(value))
        .sort(),
    [allListings]
  );

  // Validate the selected date range.
  const invalidDates = Boolean(
    startDate && endDate && startDate > endDate
  );

  // Apply filters to backend search results.
  const filteredListings = useMemo(() => {
    if (invalidDates) return [];

    return listings.filter((item) => {
      const itemDate = item.listing_date?.slice(0, 10) ?? "";

      const matchesStatus =
        !status || item.status.toLowerCase() === status;

      const matchesCategory =
        !category || item.category === category;

      const matchesLocation =
        !location || item.location === location;

      const matchesStart =
        !startDate ||
        (itemDate !== "" && itemDate >= startDate);

      const matchesEnd =
        !endDate ||
        (itemDate !== "" && itemDate <= endDate);

      return (
        matchesStatus &&
        matchesCategory &&
        matchesLocation &&
        matchesStart &&
        matchesEnd
      );
    });
  }, [
    listings,
    status,
    category,
    location,
    startDate,
    endDate,
    invalidDates,
  ]);

  // Reset all search and filter controls.
  function clearFilters() {
    setSearch("");
    setStatus("");
    setCategory("");
    setLocation("");
    setStartDate("");
    setEndDate("");
    setNearLocationId("");
    setRadiusFeet("1000");
  }

  return (
    <section className="listing-search">
      <h2>Find Lost & Found Items</h2>

      <div className="listing-filters">
        <label>
          Search Listings
          <input
            type="search"
            placeholder="Search title or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>

        <label>
          Type
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All Listings</option>
            <option value="lost">Lost</option>
            <option value="found">Found</option>
            <option value="reunited">Reunited</option>
          </select>
        </label>

        <label>
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All Categories</option>

            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label>
          Location
          <select
            value={location}
            disabled={Boolean(nearLocationId)}
            onChange={(e) => setLocation(e.target.value)}
          >
            <option value="">All Locations</option>

            {locations.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label>
          Search Near Campus Location
          <select
            value={nearLocationId}
            onChange={(e) => {
              setNearLocationId(e.target.value);
              if (e.target.value) {
                setLocation("");
              }
            }}
          >
            <option value="">Any Campus Location</option>
            {campusLocations.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Search Radius
          <select
            value={radiusFeet}
            disabled={!nearLocationId}
            onChange={(e) => setRadiusFeet(e.target.value)}
          >
            <option value="100">100 feet</option>
            <option value="250">250 feet</option>
            <option value="500">500 feet</option>
            <option value="1000">1,000 feet</option>
            <option value="2500">2,500 feet</option>
            <option value="5000">5,000 feet</option>
            <option value="10000">10,000 feet</option>
          </select>
        </label>

        <label>
          From Date
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </label>

        <label>
          To Date
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </label>
      </div>

      {filterOptionsError && (
        <p role="alert">{filterOptionsError}</p>
      )}

      {campusLocationsError && (
        <p role="alert">{campusLocationsError}</p>
      )}

      <button type="button" onClick={clearFilters}>
        Clear Filters
      </button>

      {invalidDates && (
        <p role="alert">
          End date must be on or after the start date.
        </p>
      )}

      {loading || loadedRadiusKey !== radiusKey ? (
        <p>Loading listings...</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : !invalidDates ? (
        <>
          <p>
            {filteredListings.length} matching listings
            {nearLocationId && " · Nearest first"}
          </p>

          {filteredListings.length === 0 ? (
            <p role="status">
              {!search.trim() && !nearLocationId && listings.length === 0
                ? "No listings have been posted yet."
                : "No matching listings found. Try changing your search or clearing the filters."}
            </p>
          ) : (
            <div className="listing-results">

              {filteredListings.map((item) => (
                <article
                  className="listing-card"
                  key={item.id}
                >
                  <h3>
                    <Link to={`/listings/${item.id}`}>
                      {item.title}
                    </Link>
                  </h3>

                  {/* Display the uploaded listing photo */}
                  <ListingPhoto
                    key={`${item.id}-${item.photo_key}`}
                    id={item.id}
                    title={item.title}
                    photoKey={item.photo_key}
                    maxHeight={200}
                  />

                  <p>{item.description}</p>

                  <p>
                    <strong>Type:</strong> {item.status}
                  </p>

                  <p>
                    <strong>Category:</strong>{" "}
                    {item.category}
                  </p>

                  <p>
                    <strong>Location:</strong>{" "}
                    {item.location || "Not specified"}
                  </p>

                  {nearLocationId && typeof item.distance_meters === "number" && (
                    <p>
                      <strong>Distance:</strong>{" "}
                      {Math.round(item.distance_meters / 0.3048).toLocaleString()} ft away
                    </p>
                  )}

                  <p>
                    <strong>Date:</strong>{" "}
                    {item.listing_date?.slice(0, 10) ||
                      "Not specified"}
                  </p>

                  <Link to={`/listings/${item.id}`}>
                    View &amp; Comment
                  </Link>
                </article>
              ))}
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
