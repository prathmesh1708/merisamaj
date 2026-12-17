import { useEffect, useState } from 'react';
import { PhoneCall, MessageCircle, Mail, Clock, Send, Check, Loader2 } from 'lucide-react';
import { axiosPrivate } from '../../../../core/api/axiosPrivate';

const EMPTY_CONTACT = { phone: '', whatsapp: '', email: '', hours: '' };
const formatDate = (value) => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

const ContactRow = ({ href, icon, title, text, tone, external }) => (
  <a
    href={href}
    {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
    className={`flex items-center gap-3 p-3 rounded-2xl border active:scale-[0.99] transition-transform ${tone.box}`}
  >
    <span className={`w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0 ${tone.icon}`}>{icon}</span>
    <span className="min-w-0">
      <span className="block text-[13px] font-extrabold text-slate-800">{title}</span>
      <span className="block text-[12px] font-semibold text-slate-500 break-all notranslate" translate="no">{text}</span>
    </span>
  </a>
);

const TONES = {
  phone: { box: 'bg-rose-50/60 border-rose-100', icon: 'bg-rose-500' },
  whatsapp: { box: 'bg-emerald-50/60 border-emerald-100', icon: 'bg-emerald-500' },
  email: { box: 'bg-blue-50/60 border-blue-100', icon: 'bg-blue-500' }
};

/**
 * Help & Support content: the contact details the admin set, a message box that goes to
 * the admin, the member's earlier messages with the replies, and the admin's FAQs.
 * source: 'app' (Settings) | 'matrimonial' (Matrimonial settings). The two are separate:
 * own contact details, own messages, own admin page.
 */
const SupportPanel = ({ source = 'app' }) => {
  const [contact, setContact] = useState(EMPTY_CONTACT);
  const [requests, setRequests] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    axiosPrivate.get('/member/support', { params: { source } })
      .then((res) => {
        if (cancelled) return;
        setContact({ ...EMPTY_CONTACT, ...(res.data?.data?.contact || {}) });
        setRequests(res.data?.data?.requests || []);
        setFaqs(res.data?.data?.faqs || []);
      })
      .catch(() => { if (!cancelled) setLoadError('Contact details could not be loaded. You can still send a message below.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [source]);

  const submit = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (message.trim().length < 5) { setError('Please describe your problem in a few words.'); return; }
    setSending(true);
    setError('');
    try {
      const res = await axiosPrivate.post('/member/support/requests', { message: message.trim(), source });
      setRequests(list => [res.data.data, ...list]);
      setMessage('');
      setSent(true);
    } catch (err) {
      setError(err?.response?.data?.message || 'Your message could not be sent. Please check the internet and try again.');
    } finally {
      setSending(false);
    }
  };

  const hasContact = contact.phone || contact.whatsapp || contact.email;

  return (
    <div className="space-y-4">
      {loading ? (
        <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
      ) : loadError ? (
        <p className="text-[12px] font-semibold text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">{loadError}</p>
      ) : hasContact ? (
        <div className="space-y-2">
          {contact.phone && <ContactRow href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} icon={<PhoneCall size={16} />} title="Call us" text={contact.phone} tone={TONES.phone} />}
          {contact.whatsapp && <ContactRow href={`https://wa.me/${contact.whatsapp.replace(/\D/g, '')}`} icon={<MessageCircle size={16} />} title="Chat on WhatsApp" text={contact.whatsapp} tone={TONES.whatsapp} external />}
          {contact.email && <ContactRow href={`mailto:${contact.email}`} icon={<Mail size={16} />} title="Email us" text={contact.email} tone={TONES.email} />}
          {contact.hours && (
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-500 px-1">
              <Clock size={13} className="shrink-0" /> {contact.hours}
            </p>
          )}
        </div>
      ) : null}

      {sent ? (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100 text-center">
          <span className="mx-auto w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center"><Check size={20} /></span>
          <p className="mt-2 text-[14px] font-bold text-slate-800">Message sent</p>
          <p className="text-[12px] text-slate-500 mt-0.5">Our team will reply here, and you will get a notification.</p>
          <button type="button" onClick={() => setSent(false)} className="mt-2 text-[12px] font-bold text-brand-primary">Send another message</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="support-message" className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">How can we help you?</label>
            <textarea
              id="support-message"
              rows={4}
              maxLength={2000}
              placeholder="Describe your issue or feedback in detail..."
              value={message}
              onChange={(e) => { setMessage(e.target.value); setError(''); }}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-[13px] font-medium text-slate-800 outline-none focus:border-brand-primary focus:ring-4 focus:ring-purple-50 transition-all resize-none"
            />
          </div>
          {error && <p className="text-[12px] font-semibold text-rose-600">{error}</p>}
          <button
            type="submit"
            disabled={sending}
            className="w-full py-3 bg-brand-primary text-white rounded-xl text-[14px] font-bold hover:bg-brand-dark flex items-center justify-center gap-1.5 shadow-md shadow-brand-primary/10 disabled:opacity-60"
          >
            {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            {sending ? 'Sending…' : 'Submit Request'}
          </button>
        </form>
      )}

      {requests.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Your messages</p>
          {requests.map(r => (
            <div key={r._id} className="p-3 rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-400">{formatDate(r.createdAt)}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.status === 'solved' ? 'bg-emerald-50 text-emerald-700' : r.replies.length ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'}`}>
                  {r.status === 'solved' ? 'Solved' : r.replies.length ? 'Replied' : 'Waiting for reply'}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-slate-700 whitespace-pre-line break-words">{r.message}</p>
              {r.replies.map((reply, i) => (
                <div key={i} className="mt-2 p-2.5 rounded-xl bg-purple-50 border border-purple-100">
                  <p className="text-[10.5px] font-bold text-brand-primary">Support team · {formatDate(reply.at)}</p>
                  <p className="text-[13px] text-slate-700 whitespace-pre-line break-words mt-0.5">{reply.text}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {faqs.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Frequently asked questions</p>
          {faqs.map((f, i) => (
            <div key={i} className="p-3 bg-slate-50 rounded-xl">
              <p className="text-[12.5px] font-bold text-slate-800 break-words">{f.question}</p>
              <p className="text-[12px] text-slate-500 mt-1 leading-snug whitespace-pre-line break-words">{f.answer}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SupportPanel;
