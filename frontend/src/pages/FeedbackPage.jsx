import { useEffect, useState } from 'react';
import { Loader2, MessageSquareHeart } from 'lucide-react';
import { apiRequest } from '../api/client';
import { EmptyState, LoadingSpinner, StarRatingInput, StateBanner } from '../components/UIStates';

export default function FeedbackPage() {
  const [overall, setOverall] = useState(5);
  const [route, setRoute] = useState(4);
  const [sos, setSos] = useState(5);
  const [wearable, setWearable] = useState(4);
  const [suggestions, setSuggestions] = useState('');

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadMine = async () => {
    setLoading(true);
    try {
      const items = await apiRequest('/feedback/mine');
      setHistory(items);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMine();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBanner(null);
    setSubmitting(true);
    try {
      await apiRequest('/feedback', {
        method: 'POST',
        body: JSON.stringify({
          overall_rating: overall,
          route_rating: route,
          sos_rating: sos,
          wearable_rating: wearable,
          suggestions: suggestions.trim() || null,
        }),
      });
      setSuggestions('');
      setBanner({ type: 'success', message: 'Thank you! Your feedback has been saved securely.' });
      await loadMine();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <h2 className="card-title" style={{ marginBottom: 14 }}>
          <MessageSquareHeart size={20} color="var(--cyan-400)" />
          Submit Application Feedback
        </h2>

        {banner && <StateBanner type={banner.type} message={banner.message} />}

        <form onSubmit={handleSubmit}>
          <StarRatingInput label="Overall Application Experience" value={overall} onChange={setOverall} />
          <StarRatingInput label="Safe Route Recommendation" value={route} onChange={setRoute} />
          <StarRatingInput label="Emergency SOS Experience" value={sos} onChange={setSos} />
          <StarRatingInput label="Wearable Device Experience" value={wearable} onChange={setWearable} />

          <div className="form-group">
            <label className="form-label" htmlFor="fb-suggestions">Suggestions &amp; Improvements</label>
            <textarea
              id="fb-suggestions"
              className="textarea"
              rows={4}
              value={suggestions}
              onChange={(e) => setSuggestions(e.target.value)}
              placeholder="Share what worked well or what should be improved..."
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting && <Loader2 size={16} className="spin" />}
            Submit Feedback
          </button>
        </form>
      </div>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 12 }}>My Feedback History</h3>
        {loading ? (
          <LoadingSpinner label="Loading your submitted feedback..." />
        ) : history.length === 0 ? (
          <EmptyState
            icon={MessageSquareHeart}
            title="No feedback submitted yet"
            description="Only you and authorized administrators can view your private feedback."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {history.map((f) => (
              <div
                key={f.id}
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--bg-navy)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
                  {new Date(f.created_at).toLocaleString()}
                </div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '0.84rem', marginBottom: 6 }}>
                  <span>Overall: <strong>{f.overall_rating}/5</strong></span>
                  <span>Routes: <strong>{f.route_rating}/5</strong></span>
                  <span>SOS: <strong>{f.sos_rating}/5</strong></span>
                  <span>Wearable: <strong>{f.wearable_rating}/5</strong></span>
                </div>
                {f.suggestions && (
                  <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-primary)' }}>{f.suggestions}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
