import { useEffect, useState } from "react";
import { Link, useParams, } from "react-router-dom";
import { getCurrentUser, type User } from "./auth";
import { CommentSection } from "./Components/CommentSection";

type Listing = {
    id: number;
    title: string;
    category: string;
    description: string;
    location?: string;
    status?: string;
    created_at?: string;
};

type ListingDetailProps = {
    currentUser: User | null;
};

export function ListingDetail ({currentUser }: ListingDetailProps) {
    const {id } = useParams();
    const listingId = Number(id);

    const [listing, setListings] = useState<Listing | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!id || !Number.isInteger(listingId) ||  listingId <= 0) {
            setError("Invalid listing ID");
            setLoading(false);
            return;
        }

        setLoading(true);
        setError("");

        fetch (`/api/listings/${listingId}`, { credentials: "same-origin" })
            .then(async (res) => {
                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.error || "Failed to load Listing");
                }
                return data;
            })
            .then((data) => {
                setListings(data);
                setLoading(false);
            })
            .catch((err: Error) => {
                setError(err.message || "Failed to load listing.");
                setLoading(false);
            });
        }, [id, listingId]);

    if (loading) {
        return <p>Loading listing...</p>;
    }

    if (error || !listing) {
        return (
            <div>
                <p>{error || "Listing not found."}</p>
                <Link to="/">Back to Listings page</Link>
            </div>
        );
    }

    return (
        <div>
            <Link to="/">Back to Listings page</Link>

            <article style={{ border: "1px solid #ccc", padding: "20px", borderRadius: "6px", marginTop: "15px" }}>
                <h2>{listing.title}</h2>
                <p><strong>Category:</strong> {listing.category}</p>
                {listing.location && <p><strong>Status:</strong> {listing.location}</p>}
                {listing.status && <p><strong>Status:</strong> {listing.status}</p>}
                <p>{listing.description}</p>
                {listing.created_at && (
                    <small>Posted on {new Date(listing.created_at).toLocaleDateString()}</small>
                )}
            </article>

            <hr style={{ margin: "24px 0"}} />

            <CommentSection listingId={listing.id} currentUser={currentUser} />
        </div>
    );
}