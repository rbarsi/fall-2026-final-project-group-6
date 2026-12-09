import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { type User } from "./auth";
import { CommentSection } from "./Components/CommentSection";
import { ListingPhoto } from "./Components/ListingPhoto";
import { fetchLocations, type CampusLocation } from './locations';

type Listing = {
    id: number;
    title: string;
    category: string;
    description: string;
    location?: string;
    location_id?: number | null;
    status?: string;
    listing_date?: string | null;
    reunited_on?: string | null;
    created_at?: string;
    photo_key?: string | null;
};

// Show a date-only value as the same calendar day
function formatDateOnly(value: string) {
    const [year, month, day] = value
        .slice(0, 10)
        .split('-')
        .map(Number);

    return new Date(
        year,
        month - 1,
        day
    ).toLocaleDateString('en-US');
}

function statusLabel(listing: Listing) {
    if (listing.status == 'reunited') {
        return listing.reunited_on
            ? `Reunited on ${formatDateOnly(listing.reunited_on)}`
            : 'Reunited';
    }

    if (listing.status == 'found') return 'Found';

    return 'Lost';
}

function dateLabel(status?: string) {
    if (status == 'lost') return 'Date lost';
    if (status == 'found') return 'Date found';

    return 'Date';
}

type ListingDetailProps = {
    currentUser: User | null;
};

export function ListingDetail({
    currentUser
}: ListingDetailProps) {
    const { id } = useParams();
    const listingId = Number(id);

    const [listing, setListings] =
        useState<Listing | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [locations, setLocations] = useState<CampusLocation[]>([]);

    useEffect(() => {
        fetchLocations()
            .then(setLocations)
            .catch(() => setLocations([]));
    }, []);

    useEffect(() => {
        if (
            !id ||
            !Number.isInteger(listingId) ||
            listingId <= 0
        ) {
            setError("Invalid listing ID");
            setLoading(false);
            return;
        }

        setLoading(true);
        setError("");

        fetch(`/api/listings/${listingId}`, {
            credentials: "same-origin"
        })
            .then(async (res) => {
                const data = await res.json();

                if (!res.ok) {
                    throw new Error(
                        data.error || "Failed to load Listing"
                    );
                }

                return data;
            })
            .then((data) => {
                setListings(data);
                setLoading(false);
            })
            .catch((err: Error) => {
                setError(
                    err.message || "Failed to load listing."
                );

                setLoading(false);
            });

    }, [id, listingId]);

    if (loading) {
        return <p>Loading listing...</p>;
    }
    

    if (error || !listing) {
        return (
            <div>
                <p className="form-error">{error || "Listing not found."}</p>

                <Link to="/" className="listing-link">
                    Back to Listings page
                </Link>
            </div>
        );
    }

     let matchedLocation: CampusLocation | undefined;
    
    if (listing.location_id != null) {
            matchedLocation = locations.find((loc) => loc.id == listing.location_id);
    } else if (listing.location) {
            const locationName = listing.location;
                    matchedLocation = locations.find(
                    (loc) => loc.name.toLowerCase() == locationName.toLowerCase()
                );
    }
    
    const fallbackBuilding = locations.find(
            (b) => b.name.toLowerCase() === listing.location?.toLowerCase()
    );
    
    const rawLat = (listing as { latitude?: number | null }).latitude
            ?? (matchedLocation as { latitude?: number | null } | undefined)?.latitude
            ?? fallbackBuilding?.latitude;
                const rawLng = (listing as { longitude?: number | undefined })?.longitude
                    ?? (matchedLocation as { longitude?: number | null} | undefined)?.longitude
                    ?? fallbackBuilding?.longitude;
    
            let coords: { lat: number, lng: number } | null = null;
            if (typeof rawLat === 'number' && typeof rawLng === 'number') {
                coords = { lat: rawLat, lng: rawLng };
    }
    

    return (
        <div>
            <Link to="/" className="listing-link">
                Back to Listings page
            </Link>

            <article className="listing-card">
                <h2>{listing.title}</h2>

                {/* Display the uploaded listing photo */}
                <ListingPhoto
                    key={`${listing.id}-${listing.photo_key}`}
                    id={listing.id}
                    title={listing.title}
                    photoKey={listing.photo_key}
                    maxHeight={450}
                />

            {listing.location && coords ? (
            <a
                href={`https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`}
                   target="_blank"
                    rel="noopener noreferrer"
                    className="button-link location-link"
            >
                Location: {listing.location}
            </a>
                ) : listing.location ? (
                    <p className="listing-location">Location: {listing.location}</p>
            ) : (
                    <p className="listing-location">Location: Not Specified</p>
            )}

                <p className="listing-description">{listing.description}</p>  

                <p>
                    <strong>Status:</strong>{" "}
                    {statusLabel(listing)}
                </p>

                <p>
                    <strong>Category:</strong>{" "}
                    {listing.category}
                </p>

                <p>
                    <strong>
                        {dateLabel(listing.status)}:
                    </strong>{" "}

                    {listing.listing_date
                        ? formatDateOnly(listing.listing_date)
                        : "Not specified"}
                </p>

                {listing.created_at && (
                    <small>
                        Posted on{" "}
                        {new Date(
                            listing.created_at
                        ).toLocaleDateString()}
                    </small>
                )}
            </article>

            <hr style={{ margin: "24px 0" }} />

            <CommentSection
                listingId={listing.id}
                currentUser={currentUser}
            />
        </div>
    );
}