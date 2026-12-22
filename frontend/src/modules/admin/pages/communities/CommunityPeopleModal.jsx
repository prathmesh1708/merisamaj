/**
 * The people behind a stat card on the admin community page
 * (Community Heads / Local Heads / Sub Community Heads / Users), with search.
 * Data: GET /admin/communities/:id/people?type=...&q=...
 */
import { useEffect, useRef, useState } from 'react';
import { X, Search, User, Phone, MapPin, UserMinus } from 'lucide-react';
import { axiosPrivate } from '../../../../core/api/axiosPrivate';

const ROLE_LABELS = {
  community_head: 'Community Head',
  local_head: 'Local Head',
  community_sub_head: 'Sub-Community Head',
  local_sub_head: 'Local Sub-Head'
};

const roleLabel = (p) => {
  if (p.role === 'head') return 'Community Head';
  if (ROLE_LABELS[p.accountType]) return ROLE_LABELS[p.accountType];
  if (p.role === 'admin') return 'Admin';
  return 'Member';
};

const CommunityPeopleModal = ({ communityId, communityName, type, title, onClose }) => {
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState([]);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [demotingId, setDemotingId] = useState(null);
  const seq = useRef(0);

  const handleRemoveRole = async (person) => {
    const label = roleLabel(person);
    if (!window.confirm(`Remove ${person.name || 'this user'} from ${label}? They will remain a regular member.`)) return;
    setDemotingId(person._id);
    try {
      await axiosPrivate.patch(`/admin/users/${person._id}/remove-head-role`);
      if (type === 'users') {
        setPeople(prev => prev.map(item => item._id === person._id ? { ...item, role: 'user', accountType: null } : item));
      } else {
        setPeople(prev => prev.filter(item => item._id !== person._id));
        setTotal(t => Math.max(0, t - 1));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove head role');
    } finally {
      setDemotingId(null);
    }
  };

  // Load on open, then again (debounced) while the admin types
  useEffect(() => {
    const mySeq = ++seq.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await axiosPrivate.get(`/admin/communities/${communityId}/people`, {
          params: { type, q: query.trim() || undefined }
        });
        if (mySeq !== seq.current) return;
        const data = res.data?.data || {};
        setPeople(data.people || []);
        setTotal(data.total || 0);
        setLimit(data.limit || 0);
      } catch (err) {
        if (mySeq === seq.current) setError(err.response?.data?.message || 'Failed to load the list');
      } finally {
        if (mySeq === seq.current) setLoading(false);
      }
    }, query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [communityId, type, query]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const showRole = type === 'users';

  return (
    <div className="community-modal-overlay" onClick={onClose}>
      <div
        className="community-modal"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '640px', width: '95%', maxHeight: '88vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden', borderRadius: '20px' }}
      >
        {/* Header */}
        <div style={{ padding: '18px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900, color: '#0f172a' }}>{title}</h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
              {communityName} • {loading && !people.length ? 'Loading…' : `${total.toLocaleString()} ${total === 1 ? 'person' : 'people'}${query.trim() ? ' match' : ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{ background: '#f8fafc', border: 'none', borderRadius: '12px', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#64748b', flexShrink: 0 }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Search */}
        <div style={{ padding: '12px 22px', borderBottom: '1px solid #f1f5f9' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: '12px', padding: '0 12px' }}>
            <Search size={16} style={{ color: '#94a3b8', flexShrink: 0 }} />
            <input
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by name, phone, email, city or sub-community..."
              style={{ border: 'none', background: 'transparent', outline: 'none', padding: '10px 0', width: '100%', fontSize: '0.88rem', color: '#1e293b' }}
            />
          </div>
        </div>

        {/* List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '10px 22px 18px', background: '#fafbfc' }}>
          {error ? (
            <p style={{ textAlign: 'center', color: '#e11d48', fontWeight: 700, padding: '24px 0' }}>⚠️ {error}</p>
          ) : loading && !people.length ? (
            <p style={{ textAlign: 'center', color: '#94a3b8', padding: '24px 0' }}>Loading…</p>
          ) : !people.length ? (
            <p style={{ textAlign: 'center', color: '#94a3b8', padding: '24px 0' }}>
              {query.trim() ? `No one matches "${query.trim()}".` : 'No one here yet.'}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', opacity: loading ? 0.6 : 1 }}>
              {people.map(p => {
                const inactive = p.accountStatus && p.accountStatus !== 'active';
                return (
                  <div key={p._id} style={{ display: 'flex', alignItems: 'center', gap: '12px', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '10px 12px' }}>
                    <div style={{ width: '42px', height: '42px', borderRadius: '12px', overflow: 'hidden', background: '#f1f5f9', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                      {p.avatar ? <img src={p.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <User size={18} />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '0.9rem' }}>{p.name || 'Unnamed'}</span>
                        {showRole && roleLabel(p) !== 'Member' && (
                          <span style={{ fontSize: '0.66rem', fontWeight: 800, color: '#4338ca', background: '#eef2ff', borderRadius: '999px', padding: '2px 8px' }}>{roleLabel(p)}</span>
                        )}
                        {!showRole && p.designation && p.designation !== roleLabel(p) && (
                          <span style={{ fontSize: '0.66rem', fontWeight: 800, color: '#be185d', background: '#fdf2f8', borderRadius: '999px', padding: '2px 8px' }}>{p.designation}</span>
                        )}
                        {inactive && (
                          <span style={{ fontSize: '0.66rem', fontWeight: 800, color: '#b45309', background: '#fffbeb', borderRadius: '999px', padding: '2px 8px', textTransform: 'capitalize' }}>{p.accountStatus}</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '0.76rem', color: '#64748b', marginTop: '3px' }}>
                        {p.phone && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Phone size={12} /> {p.phone}</span>}
                        {(p.city || p.subCommunity) && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <MapPin size={12} /> {[p.subCommunity, p.city].filter(Boolean).join(' • ')}
                          </span>
                        )}
                        {!showRole && p.group && <span>{p.group}</span>}
                        {p.memberId && <span>ID {p.memberId}</span>}
                      </div>
                    </div>
                    {roleLabel(p) !== 'Member' && p.role !== 'admin' && (
                      <button
                        type="button"
                        disabled={demotingId === p._id}
                        onClick={() => handleRemoveRole(p)}
                        title={`Remove ${roleLabel(p)} role`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '6px 10px',
                          borderRadius: '10px',
                          border: '1px solid #fecdd3',
                          background: '#fff1f2',
                          color: '#be123c',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: demotingId === p._id ? 'wait' : 'pointer',
                          flexShrink: 0,
                          opacity: demotingId === p._id ? 0.6 : 1
                        }}
                      >
                        <UserMinus size={13} />
                        {demotingId === p._id ? 'Removing…' : 'Remove Role'}
                      </button>
                    )}
                  </div>
                );
              })}
              {limit > 0 && total > people.length && (
                <p style={{ textAlign: 'center', fontSize: '0.76rem', color: '#94a3b8', margin: '6px 0 0' }}>
                  Showing the first {people.length} of {total.toLocaleString()} — search to find someone specific.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CommunityPeopleModal;
