import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageSquare, RefreshCw, Search, Star } from 'lucide-react';
import { getAdminFeedback } from '../services/api';

const StarDisplay = ({ rating }) => (
  <div className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((value) => (
      <Star
        key={value}
        size={15}
        className={value <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}
      />
    ))}
    <span className="ml-1.5 text-xs font-bold text-slate-700">{rating}/5</span>
  </div>
);

const FeedbackTab = () => {
  const [data, setData] = useState({ summary: {}, feedbacks: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');

  const fetchFeedback = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError('');
    try {
      const res = await getAdminFeedback();
      setData({
        summary: res?.summary || {},
        feedbacks: Array.isArray(res?.feedbacks) ? res.feedbacks : [],
      });
    } catch (err) {
      setError(err?.error || err?.message || 'Failed to load user feedbacks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFeedback(true);
    const timer = window.setInterval(() => fetchFeedback(false), 5000);
    return () => window.clearInterval(timer);
  }, [fetchFeedback]);

  const filteredFeedbacks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.feedbacks.filter((item) => {
      if (typeFilter !== 'all' && item.feedback_type !== typeFilter) return false;
      if (!q) return true;
      return (
        (item.username || '').toLowerCase().includes(q) ||
        (item.comment || '').toLowerCase().includes(q) ||
        (item.order_items || '').toLowerCase().includes(q)
      );
    });
  }, [data.feedbacks, typeFilter, search]);

  const summary = data.summary || {};

  return (
    <section className="space-y-6">
      <div className="glass-card p-5 sm:p-6">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="section-title flex items-center gap-2">
              <MessageSquare size={22} className="text-[var(--primary)]" />
              User Feedback &amp; Ratings
            </h2>
            <p className="section-copy">Order-level ratings and overall system reviews submitted by users.</p>
          </div>
          <button className="cn-button cn-button-secondary" onClick={() => fetchFeedback(true)} type="button">
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-2xl bg-[var(--error-container)] p-3 text-sm font-bold text-[var(--error)]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/70 bg-white/80 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Overall Rating</div>
            <div className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-slate-900">
              {summary.avgOverallRating || 0}
              <Star size={18} className="fill-amber-400 text-amber-400" />
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-white/80 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">System Rating</div>
            <div className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-indigo-700">
              {summary.avgSystemRating || 0}
              <Star size={18} className="fill-amber-400 text-amber-400" />
            </div>
            <div className="text-xs text-slate-500">{summary.systemCount || 0} reviews</div>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-white/80 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Order Rating</div>
            <div className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-emerald-700">
              {summary.avgOrderRating || 0}
              <Star size={18} className="fill-amber-400 text-amber-400" />
            </div>
            <div className="text-xs text-slate-500">{summary.orderCount || 0} orders rated</div>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-white/80 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Feedbacks</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">{summary.totalCount || 0}</div>
          </div>
        </div>
      </div>

      <div className="glass-card p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {[
              ['all', 'All Feedback'],
              ['system', 'System Reviews'],
              ['order', 'Order Ratings'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTypeFilter(id)}
                className={`cn-button ${typeFilter === id ? 'cn-button-primary' : 'cn-button-secondary'}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              className="form-input pl-9"
              placeholder="Search user, items, comment..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl bg-white/70 p-8 text-center text-sm font-semibold text-slate-500">
            Loading feedbacks...
          </div>
        ) : filteredFeedbacks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm font-semibold text-slate-500">
            No feedback entries match this filter yet.
          </div>
        ) : (
          <div className="cn-table-wrap max-h-[620px]">
            <table className="cn-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Scope</th>
                  <th>Rating</th>
                  <th>Details / Items</th>
                  <th>Comment</th>
                  <th className="text-right">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {filteredFeedbacks.map((fb) => (
                  <tr key={fb.id}>
                    <td className="font-bold text-slate-800">{fb.username}</td>
                    <td>
                      <span
                        className={`cn-chip text-xs font-bold uppercase ${
                          fb.feedback_type === 'system' ? 'cn-chip-warm' : 'cn-chip-success'
                        }`}
                      >
                        {fb.feedback_type === 'system' ? 'System' : 'Order'}
                      </span>
                    </td>
                    <td>
                      <StarDisplay rating={fb.rating} />
                    </td>
                    <td className="text-xs font-semibold text-slate-700">
                      {fb.feedback_type === 'order' ? (
                        <div>
                          <div>{fb.order_items || 'Order'}</div>
                          {fb.order_timestamp ? (
                            <div className="text-[11px] text-slate-400">
                              Booked {new Date(fb.order_timestamp * 1000).toLocaleString()}
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-slate-500">Entire BiteSpeed System</span>
                      )}
                    </td>
                    <td className="max-w-xs text-sm text-slate-700">
                      {fb.comment ? fb.comment : <span className="italic text-slate-400">No comment</span>}
                    </td>
                    <td className="text-right text-xs font-medium text-slate-500 whitespace-nowrap">
                      {fb.created_at ? new Date(fb.created_at * 1000).toLocaleString() : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};

export default FeedbackTab;
