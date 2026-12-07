import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchLocations, type CampusLocation } from '../locations';

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

const ALLOWED_PHOTO_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp'
];

export default function ListingForm() {
    const [formData, setFormData] = useState({
        title: '',
        category: '',
        description: '',
        status: 'lost',
        location_id: '',
        listing_date: '',
    });

    const navigate = useNavigate();

    const [error, setError] = useState('');
    const [photoError, setPhotoError] = useState('');
    const [loading, setLoading] = useState(false);
    const [locations, setLocations] = useState<CampusLocation[]>([]);

    const [photo, setPhoto] = useState<File | null>(null);
    const [photoPreview, setPhotoPreview] = useState('');

    const photoInputRef = useRef<HTMLInputElement>(null);

    // Load the campus locations for the dropdown
    useEffect(() => {
        fetchLocations()
            .then(setLocations)
            .catch((err) => setError(err.message));
    }, []);

    // Create and clean up the image preview
    useEffect(() => {
        if (!photo) {
            setPhotoPreview('');
            return;
        }

        const previewUrl = URL.createObjectURL(photo);
        setPhotoPreview(previewUrl);

        return () => URL.revokeObjectURL(previewUrl);
    }, [photo]);

    // Validate the selected photo
    const handlePhotoChange = (
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        setPhotoError('');

        const selectedPhoto = e.target.files?.[0];

        if (!selectedPhoto) {
            setPhoto(null);
            return;
        }

        if (!ALLOWED_PHOTO_TYPES.includes(selectedPhoto.type)) {
            setPhotoError(
                'Only JPEG, PNG and WebP images are supported.'
            );

            setPhoto(null);
            e.target.value = '';
            return;
        }

        if (selectedPhoto.size > MAX_PHOTO_SIZE) {
            setPhotoError(
                'Photo must be 5 MB or smaller.'
            );

            setPhoto(null);
            e.target.value = '';
            return;
        }

        setPhoto(selectedPhoto);
    };

    // Remove the selected photo
    const removePhoto = () => {
        setPhoto(null);
        setPhotoError('');

        if (photoInputRef.current) {
            photoInputRef.current.value = '';
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (photoError || loading) {
            return;
        }

        setLoading(true);

        try {
            const body = new FormData();

            // Add all existing listing fields
            Object.entries(formData).forEach(([key, value]) => {
                body.append(key, value);
            });

            // Attach the optional photo
            if (photo) {
                body.append('photo', photo);
            }

            const response = await fetch('/api/listings', {
                method: 'POST',
                credentials: 'same-origin',
                body: body,
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || 'Failed to create listing.'
                );
            }

            navigate('/');

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Failed to submit listing. Please try again.'
            );

        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="listing-form">

            <h2>Report Lost or Found Item.</h2>

            {error && (
                <div role="alert" className="form-error">
                    {error}
                </div>
            )}

            {error && <p role="alert" className="form-error">{error}</p>}

            <label>Title / Item Name</label>
            <input
                type="text"
                value={formData.title}
                onChange={(e) =>
                    setFormData({
                        ...formData,
                        title: e.target.value
                    })
                }
                required
            />

            <label>Category</label>
            <input
                type="text"
                placeholder="Electronics, ID, Card, Car Keys"
                value={formData.category}
                onChange={(e) =>
                    setFormData({
                        ...formData,
                        category: e.target.value
                    })
                }
                required
            />

            <label>Location</label>
            <select
                value={formData.location_id}
                onChange={(e) =>
                    setFormData({
                        ...formData,
                        location_id: e.target.value
                    })
                }
                style={{
                    padding: '8px',
                    borderRadius: '4px',
                    border: '1px solid #ccc'
                }}
                required
            >
                <option value="">
                    Where was it lost or found?
                </option>

                {locations.map((location) => (
                    <option
                        key={location.id}
                        value={location.id}
                    >
                        {location.name}
                    </option>
                ))}
            </select>

            <label>Date</label>
            <input
                type="date"
                value={formData.listing_date}
                onChange={(e) =>
                    setFormData({
                        ...formData,
                        listing_date: e.target.value
                    })
                }
                required
            />

            <label>Status</label>
            <select
                value={formData.status}
                onChange={(e) =>
                    setFormData({
                        ...formData,
                        status: e.target.value
                    })
                }
                style={{
                    padding: '8px',
                    borderRadius: '4px',
                    border: '1px solid #ccc'
                }}
            >
                <option value="lost">Lost</option>
                <option value="found">Found</option>
            </select>

            <label>Description</label>
            <textarea
                placeholder="Please provide as many details about the item as you can."
                value={formData.description}
                onChange={(e) =>
                    setFormData({
                        ...formData,
                        description: e.target.value
                    })
                }
                required
            />

            {/* Optional photo attachment */}
            <label htmlFor="listing-photo">
                Item Photo (Optional)
            </label>

            <input
                id="listing-photo"
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                disabled={loading}
            />

            <small style={{ color: '#667' }}>
                Supported formats: JPEG, PNG and WebP.
                Maximum file size: 5 MB.
            </small>

            {photoError && (
                <div role="alert" style={{ color: 'red' }}>
                    {photoError}

                    <button
                        type="button"
                        onClick={removePhoto}
                        disabled={loading}
                        style={{ marginLeft: '8px' }}
                    >
                        Continue without photo
                    </button>
                </div>
            )}

            {/* Display the selected image before submission */}
            {photo && photoPreview && (
                <div
                    style={{
                        border: '1px solid #ccc',
                        borderRadius: '8px',
                        padding: '12px',
                        margin: '10px 0'
                    }}
                >
                    <img
                        src={photoPreview}
                        alt="Selected item preview"
                        style={{
                            width: '100%',
                            maxHeight: '250px',
                            objectFit: 'contain',
                            borderRadius: '6px'
                        }}
                    />

                    <p style={{ fontSize: '13px' }}>
                        {photo.name}
                    </p>

                    <button
                        type="button"
                        onClick={removePhoto}
                        disabled={loading}
                        style={{
                            background: '#c62828',
                            color: '#fff',
                            border: 'none',
                            padding: '8px 12px',
                            borderRadius: '4px',
                            cursor: 'pointer'
                        }}
                    >
                        Remove Photo
                    </button>
                </div>
            )}

            <button
                type="submit"
                disabled={loading || Boolean(photoError)}
            >
                {loading
                    ? 'Submitting...'
                    : 'Submit New Listing'}
            </button>

        </form>
    );
}