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

    const getStatusStyle = (status: string): React.CSSProperties => {
        switch (status) {
            case 'lost': return { background: '#ffebee', color: '#c62828' };
            case 'found': return { background: '#e8f5e9', color: '#2e7d32' };
            case 'reunited': return { background: '#e3f2fd', color: '#1565c0' };
            default: return { background: '#f5f5f5', color: '#667' };
        };
    }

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

    return (
        <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px', fontFamily: 'sans-serif' }}>


        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
            <input
                type="search"
                placeholder="Search titles and descriptions, e.g. water bottle"
                value={searchText}
                onChange={e => setSearchText(e.target.value)}
                maxLength={200}
                style={{ flex: 1, padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }}
            />
            <button type="submit" style={{ background: '#0a4b32', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}>
                Search
            </button>
            {activeSearch && (
                <button type="button" onClick={handleClearSearch} style={{ background: 'none', border: '1px solid #ccc', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer' }}>
                    Clear
                </button>
            )}
        </form>

        <h3>{activeSearch ? `Results for "${activeSearch}"` : 'Recent listings...'}</h3>

        {loading && <p>Loading items...</p>}
        {error && <p style={{ color: 'red' }}>{error}</p>}

        {!loading && !error && listings.length == 0 && (
            activeSearch
                ? <p>No listings match "{activeSearch}". Try different words.</p>
                : <p>No lost or found items posted yet. Be the first to post!</p>
        )}

        <div style={{ display: 'grid', gap: '15px' }}>
            {listings.map((item) => (
                <div key={item.id} style={{ border: '1px solid #e0e0e0', padding: '16px', borderRadius: '8px', background: '#fff' }}>
                    {editingId == item.id ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Title</label>
                            <input
                                type="text"
                                value={editForm.title}
                                onChange={e => setEditForm({ ...editForm, title: e.target.value })}
                                style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc' }}
                                />

                            <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Category</label>
                            <input
                                type="text"
                                value={editForm.category}
                                onChange={e => setEditForm({ ...editForm, category: e.target.value })}
                                style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc' }}
                            />

                            <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Location</label>
                            <select
                                value={editForm.location_id}
                                onChange={e => setEditForm({ ...editForm, location_id: e.target.value })}
                                style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc' }}
                            >
                                <option value="">{item.location_id ? 'Choose a campus location' : (item.location || 'Choose a campus location')}</option>
                                {locations.map(location => (
                                    <option key={location.id} value={location.id}>{location.name}</option>
                                ))}
                            </select>

                            <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Status</label>
                           
                            <select
                                value={editForm.status}
                                onChange={e => setEditForm({ ...editForm, status: e.target.value as any })}
                                style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc' }}
                            >

                            <option value="lost">Lost</option>
                            <option value="found">Found</option>
                            <option value="reunited">Reunited</option>
                        </select>

                        <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Description</label>
                            <input
                                type="text"
                                value={editForm.description}
                                onChange={e => setEditForm({ ...editForm, description: e.target.value })}
                                style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc' }}
                            />

                        <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                            <button onClick={() => handleSaveEdit(item.id)} style={{ background: '#ccc', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer' }}>
                                Save
                            </button>
                            <button onClick={() => setEditingId(null)} style={{ background: '#ccc', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer' }} >
                                Cancel
                            </button>
                        </div>
                    </div>
                    ) : (
                        <>
                        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                            <span style={{ fontSize: '12px', padding: '3px 8px', borderRadius: '4px', fontWeight: 'bold', textTransform: 'uppercase', ...getStatusStyle(item.status) }}>
                                {(() => {
                                    if (item.status == 'reunited' && item.reunited_on) {
                                        return `REUNITED ON: ${formatReunitedOnDate(item.reunited_on)}`;
                                    } else if (item.status == 'reunited') {
                                        return 'REUNITED';
                                    } else {
                                        return item.status || 'lost';
                                    }
                                })()}
                            </span>
                        <span style={{ fontSize: '12px', background: '#eef2f0', padding: '3px 8px', borderRadius: '4px', fontWeight: 'bold' }}>
                            {item.category}
                    </span>
                </div>
                            
                    <h4 style={{ margin: '8px 0 4px 0' }}>
                        <Link to={`/listings/${item.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                        {item.title}
                        </Link>
                    </h4>
                    <ListingPhoto
                        key={`${item.id}-${item.photo_key}`}
                        id={item.id}
                        title={item.title}
                        photoKey={item.photo_key}
                        maxHeight={250}
                    />

                    {item.location && (
                        <p style={{ color: '#555', fontSize: '13px', margin: '0 0 6px 0' }}>Location: {item.location}</p>
                    )}
                    <p style={{ color: '#667', margin: '0 0 10px 0' }}>{item.description}</p>

                    <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginTop: '12px' }}>
                        <Link to={`/listings/${item.id}`} style={{ color: '#0a4b32', fontWeight: 'bold', textDecoration: 'none' }}>
                        View &amp; Comment
                        </Link>
                        <button
                            onClick={() => handleStartEdit(item)}
                            style={{ background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontSize: '13px', padding: 0, textDecoration: 'underline' }}
                            >
                                Edit
                            </button>
                            <button
                                onClick={() => void handleDelete(item.id)}
                                style={{ background: 'none', border: 'none', color: '#c62828', cursor: 'pointer', fontSize: '13px', padding: 0 }}
                                >
                                    Permanent Delete
                                </button>
                        </div>
                    </>
                  )}
                </div>
            ))}
        </div>
        </div>
    );
}

export default Home;