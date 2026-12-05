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
            <p style={{ color: "#667", fontSize: "13px" }}>
                Photo unavailable.
            </p>
        );
    }

    return (
        <img
            src={`/api/listings/${id}/photo`}
            alt={`Photo of ${title}`}
            loading="lazy"
            onError={() => setFailed(true)}
            style={{
                width: "100%",
                maxHeight: `${maxHeight}px`,
                objectFit: "contain",
                borderRadius: "8px",
                margin: "10px 0",
                background: "#f5f5f5"
            }}
        />
    );
}