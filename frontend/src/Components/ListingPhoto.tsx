import { useState } from "react";

type ListingPhotoProps = {
    id: number;
    title: string;
    photoKey?: string | null;
    maxHeight?: number;
};

export function ListingPhoto({
    id,
    title,
    photoKey,
    maxHeight = 250
}: ListingPhotoProps) {
    const [failed, setFailed] = useState(false);

    if (!photoKey) {
        return null;
    }

    if (failed) {
        return (
            <p className="form-hint">
                Photo unavailable.
            </p>
        );
    }

    return (
        <img
            className="listing-photo"
            src={`/api/listings/${id}/photo`}
            alt={`Photo of ${title}`}
            loading="lazy"
            onError={() => setFailed(true)}
            // Each page picks its own photo height
            style={{ maxHeight: `${maxHeight}px` }}
        />
    );
}
