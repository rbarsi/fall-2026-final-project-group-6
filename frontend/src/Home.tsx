import { ListingPhoto } from "./Components/ListingPhoto";
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { fetchLocations, type CampusLocation } from './locations';

interface Listing {
    photo_key?: string | null;
    id: number;
    title: string;
    category: string;
    description: string;
    status: 'lost' | 'found' | 'reunited';
    location: string | null;
    location_id: number | null;
    created_at: string;
    reunited_on: string | null;
}

function formatReunitedOnDate(value: string) {
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    return new Date(year, month -1, day).toLocaleDateString('en-US');
}

export function Home() {
    const [listings, setListings] = useState<Listing[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string>('');
    const [locations, setLocations] = useState<CampusLocation[]>([]);
    const [searchText, setSearchText] = useState('');
    const [activeSearch, setActiveSearch] = useState('');

    const [editingId, setEditingId] = useState<number | null>(null);
    const [editForm, setEditForm] = useState ({
        title: '',
        category: '',
        description: '',
        status: 'lost' as 'lost' | 'found' | 'reunited',
        location_id: '',
    });

    const handleStartEdit = (item: Listing) => {
        setEditingId(item.id);
        setEditForm({
            title: item.title,
            category: item.category,
            description: item.description,
            status: item.status,
            location_id: item.location_id ? String(item.location_id) : '',
        });
    };

    const handleSaveEdit = async (id: number) => {
        // Older listings may not have a campus location yet, so only send one if chosen
        const { location_id, ...fields } = editForm;
        const chosenLocation = locations.find(location => String(location.id) == location_id);

        try {
            const res  = await fetch(`/api/listings/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(chosenLocation ? { ...fields, location_id: chosenLocation.id } : fields),
            });

            if (!res.ok) throw new Error('Failed to update');

            const now = new Date();
            const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

            setListings(listings.map(item => item.id == id ? {
                ...item,
                ...fields,
                reunited_on: fields.status == 'reunited' ? (item.reunited_on || today) : null,
                ...(chosenLocation ? { location_id: chosenLocation.id, location: chosenLocation.name } : {}),
            } : item ));
            setEditingId(null);
        } catch (err) {
            alert('Could not update listing.');
        }
    };

    const handleDelete = async (id: number) => {
        if (confirm('Are you SURE you want to PERMANENTLY DELETE this listing?')) {
            try {
                const res = await fetch(`/api/listings/${id}`, { method: 'DELETE' });
                if (!res.ok) throw new Error('FAILED to delete');
                setListings(listings.filter(item => item.id != id));
            } catch (err) {
                alert('Could not delete listing.');
            }
        }
    };
    
    // Load all listings, or only the ones matching a keyword search
    async function fetchListings(search: string) {
        setLoading(true);
        setError('');

        try {
            const url = search ? `/api/listings?q=${encodeURIComponent(search)}` : '/api/listings';
            const response = await fetch(url);
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'FAILED to fetch listings');
            setListings(data);
            setActiveSearch(search);
        } catch (err: any) {
            setError(err.message || 'Could not load listings');
        } finally {
            setLoading(false);
        }
    }

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        void fetchListings(searchText.trim());
    };

    const handleClearSearch = () => {
        setSearchText('');
        void fetchListings('');
    };

    useEffect(() => {
      fetchListings('');

      // Campus locations for the edit form's dropdown
      fetchLocations()
        .then(setLocations)
        .catch(() => setLocations([]));

    }, []);

    const [FocusTarget, setFocusTarget] = useState<{
        listingId: number;
        lat: number;
        lng: number;
        nonce: number;
    } | null>(null);

    const onSelectLocation = (target: {
        listingId: number;
        lat: number;
        lng: number;
        nonce: number;
    }) => {
        setFocusTarget(target);
    };

    return (
        <section className="listing-search">


        <form onSubmit={handleSearch} className="button-row">
            <input
                type="search"
                placeholder="Search titles and descriptions, e.g. water bottle"
                value={searchText}
                onChange={e => setSearchText(e.target.value)}
                maxLength={200}
            />
            <button type="submit">
                Search
            </button>
            {activeSearch && (
                <button type="button" className="button-secondary" onClick={handleClearSearch}>
                    Clear
                </button>
            )}
        </form>

        <h3>
            {(() => {
                if (activeSearch) {
                    return 'Results for "' + activeSearch + '"';
                } else {
                    return 'Recent listings:'
                }
            })()}
        </h3>

        {loading && <p>Loading items...</p>}
        {error && <p className="form-error">{error}</p>}

        {!loading && !error && listings.length == 0 && (
            (() => {
                if (activeSearch) {
                    return <p>No listings match "{activeSearch}". Try different words.</p>
                } else {
                    return <p>No lost or found items posted yet. Be the first to post!</p>
                }
            })()
        )}

        <div className="listing-results">
            {listings.map((item) => {
                let matchedLocation: CampusLocation | undefined;

                if (item.location_id != null) {
                    matchedLocation = locations.find((loc) => loc.id == item.location_id);
                } else if (item.location) {
                    const locationName = item.location;
                    matchedLocation = locations.find(
                        (loc) => loc.name.toLowerCase() == locationName.toLowerCase()
                    );
                }

                const fallbackBuilding = locations.find(
                    (b) => b.name.toLowerCase() === item.location?.toLowerCase()
                );

                const rawLat = (item as { latitude?: number | null }).latitude
                    ?? (matchedLocation as { latitude?: number | null } | undefined)?.latitude
                    ?? fallbackBuilding?.latitude;
                const rawLng = (item as { longitude?: number | undefined })?.longitude
                    ?? (matchedLocation as { longitude?: number | null} | undefined)?.longitude
                    ?? fallbackBuilding?.longitude;

                let coords: { lat: number, lng: number } | null = null;
                if (typeof rawLat === 'number' && typeof rawLng === 'number') {
                    coords = { lat: rawLat, lng: rawLng };
                }


                return (
                <div key={item.id} className="listing-card">
                    {editingId == item.id ? (
                        <div className="form-stack">
                        <div className="form-field">
                            <label>Title</label>
                            <input
                                type="text"
                                value={editForm.title}
                                onChange={e => setEditForm({ ...editForm, title: e.target.value })}
                                />
                        </div>

                        <div className="form-field">
                            <label>Category</label>
                            <input
                                type="text"
                                value={editForm.category}
                                onChange={e => setEditForm({ ...editForm, category: e.target.value })}
                            />
                        </div>

                        <div className="form-field">
                            <label>Location</label>
                            <select
                                value={editForm.location_id}
                                onChange={e => setEditForm({ ...editForm, location_id: e.target.value })}
                            >
                                <option value="">
                                    {(() => {
                                        if (item.location_id) {
                                            return 'Choose a campus location';
                                        } else if (item.location) {
                                            return item.location;
                                        } else {
                                            return 'Choose a campus location';
                                        }
                                    })()}
                                </option>
                                {locations.map(location => (
                                    <option key={location.id} value={location.id}>{location.name}</option>
                                ))}
                            </select>
                            </div>

                            <div className="form-field">
                            <label>Status</label>
                            <select
                                value={editForm.status}
                                onChange={e => setEditForm({ ...editForm, status: e.target.value as any })}
                            >
                            <option value="lost">Lost</option>
                            <option value="found">Found</option>
                            <option value="reunited">Reunited</option>
                        </select>
                        </div>

                        <div className="form-field">
                        <label>Description</label>
                            <input
                                type="text"
                                value={editForm.description}
                                onChange={e => setEditForm({ ...editForm, description: e.target.value })}
                            />
                            </div>

                        <div className="button-row">
                            <button type="button" onClick={() => handleSaveEdit(item.id)}>
                                Save
                            </button>
                            <button
                            type="button" 
                            className="button-secondary" 
                            onClick={() => setEditingId(null)}
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                    ) : (
                        <>
                        <div className="listing-badges">
                            <span className="listing-badge listing-badge--category">
                                {item.category}
                            </span>
                            <span
                                className={(() => {
                                    if (item.status == 'lost') {
                                        return 'listing-badge listing-badge--lost';
                                    } else if (item.status == 'found') {
                                        return 'listing-badge listing-badge--found';
                                    } else if (item.status == 'reunited') {
                                        return 'listing-badge listing-badge--reunited';
                                    } else {
                                        return 'listing-badge';
                                    }
                                })()}
                                >
                                {(() => {
                                    if (item.status == 'reunited' && item.reunited_on) {
                                        return 'REUNITED ON: ' + formatReunitedOnDate(item.reunited_on);
                                    } else if (item.status == 'reunited') {
                                        return 'REUNITED';
                                    } else {
                                        return item.status || 'lost';
                                    }
                                })()}
                            </span>
                </div>
                            
                    <h3>
                        <Link to={'/listings/' + item.id}  className="listing-link">
                        {item.title}
                        </Link>
                    </h3>
                    <ListingPhoto
                        key={item.id + '-' + item.photo_key}
                        id={item.id}
                        title={item.title}
                        photoKey={item.photo_key}
                    />

                    {item.location && coords ? (
                        <a
                            href={`https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="button-link location-link"
                            >
                                location: {item.location}
                            </a>
                        ) : item.location ? (
                            <p className="listing-location">Location: {item.location}</p>
                        ) : null}
                        <p className="listing-description">{item.description}</p>
                    <div className="listing-actions">
                        <Link to={'/listings/' + item.id}>
                        View &amp; Comment
                        </Link>
                        <button
                            type="button"
                            className="button-link"
                            onClick={() => handleStartEdit(item)}
                            >
                                Edit
                            </button>
                            <button
                                type="button"
                                className="button-link form-error"
                                onClick={() => void handleDelete(item.id)}
                                >
                                    Permanent Delete
                                </button>
                        </div>
                    </>
                  )}
                </div>
                );
            })}
        </div>
        </section>
    );
}

export default Home;