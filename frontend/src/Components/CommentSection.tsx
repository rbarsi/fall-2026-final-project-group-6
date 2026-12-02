import { useEffect, useState } from "react";
import type { User } from "../auth";

export type CommentItem = {
    id: number;
    content: string;
    user_id: number;
    listing_id: number;
    created_at: string;
    author_name: string;
};

type CommentSectionProps = {
    listingId: number;
    currentUser: User | null;
};

export function CommentSection({ listingId, currentUser }: CommentSectionProps) {
    const [comments, setComments] = useState<CommentItem[]>([]);
    const [newContent, setNewContent] = useState("");
    const [error, setError] = useState("");
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editContent, setEditContent] = useState("");

    function startEditing(comment: CommentItem) {
        setError("");
        setEditingId(comment.id);
        setEditContent(comment.content);
    }

    async function handleSaveEdit(commentId: number) {
        setError("");

        const response = await fetch(`/api/comments/${commentId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ content: editContent }),
        });

        const data = await response.json();
        if (!response.ok) {
            setError(data.error || "Could NOT update comment.");
            return;
        }

        setEditingId(null);
        setEditContent("");
        await loadComments();
    }

    async function handleDelete(commentId: number) {
        setError("");

        const response = await fetch(`/api/comments/${commentId}`, {
            method: "DELETE",
            credentials: "same-origin",
        });

        if (!response.ok) {
            let message = "Could NOT delete comment.";
            try {
                const data = await response.json();
                if (data.error) message = data.error;
            } catch {

            }
            setError(message);
            return;
        }
        if (editingId == commentId) {
            setEditingId(null);
            setEditContent("");
        }
        await loadComments();
    }

    async function loadComments() {
        setError("");
        const response= await fetch(`/api/comments/listing/${listingId}`, {
            credentials: "same-origin",
        });
        const data = await response.json();

        if (!response.ok) {
            setError(data.error || "Could not load comments");
            return;
        }

        setComments(data);
    }

    useEffect(() => {
        loadComments();
    }, [listingId]);

    async function handleCreate(e: React.FormEvent) {
        e.preventDefault();
        setError("");

        const response = await fetch("/api/comments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
                listing_id: listingId,
                content: newContent,
            }),
        });

        const data = await response.json();
        if (!response.ok) {
            setError(data.error || "Could NOT post comment.");
            return;
        }

        setNewContent("");
        await loadComments();
    }
    

    return (
        <section className="comments">
            <h3>Comments</h3>
            {error && <p role="alert" className="form-error">{error}</p>}

            {comments.length == 0 ? (
                <p>No comments yet.</p>
            ) : (
                <ul className="comment-list">
                    {comments.map((comment) => (
                        <li key={comment.id}>
                            <strong>{comment.author_name}</strong> {" "} 
                            <span>{new Date(comment.created_at).toLocaleDateString()}</span>
                            {editingId == comment.id ? (
                                <div className="form-stack">
                                    <textarea
                                        value={editContent}
                                        onChange={(e) => setEditContent(e.target.value)}
                                    />
                                    <div className="button-row">
                                        <button type="button" onClick={() => void handleSaveEdit(comment.id)}>Save</button>
                                        <button type="button" className="button-secondary" onClick={() => { setEditingId(null); setEditContent(""); }}>Cancel</button>
                                    </div>
                                </div>
                            ) : (
                            <p>{comment.content}</p>
                        )}
                        {currentUser && currentUser.id == comment.user_id && editingId != comment.id &&  (
                            <div className="button-row">
                                <button type="button" className="button-secondary" onClick={() => startEditing(comment)}>Edit</button>
                                <button type="button" className="button-danger" onClick={() => void handleDelete(comment.id)}>Delete</button>
                            </div>
                        )}
                        </li>
                      ))}
                    </ul>
                    )}

                    {currentUser ? (
                        <form className="form-stack" onSubmit={handleCreate}>
                            <textarea
                                value={newContent}
                                onChange={(e) => setNewContent(e.target.value)}
                                placeholder="Write a comment."
                                />
                                <button type="submit">Post Comment!</button>
                                </form>
                            ) : (
                                <p>Please log in to post a comment.</p>
                            )}
                            </section>
                        );
}