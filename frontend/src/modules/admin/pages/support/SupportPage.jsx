import { useCallback, useEffect, useState } from 'react';
import { LifeBuoy, Phone, MessageCircle, Mail, Clock, Send, Check, CheckCircle2, RotateCcw, Loader2, Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { supportService, matrimonialSupportService } from '../../services/supportService';

const EMPTY_CONTACT = { phone: '', whatsapp: '', email: '', hours: '' };
const formatDateTime = (value) => new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const inputClass = 'w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20';
// The sidebar's red badge reloads on this event
const notifyChanged = () => window.dispatchEvent(new Event('support-requests:changed'));

const TABS = [{ key: 'open', label: 'New messages' }, { key: 'solved', label: 'Solved' }, { key: 'contact', label: 'Contact details' }, { key: 'faqs', label: 'Questions (FAQs)' }];

const DESKS = {
  app: {
    service: supportService,
    title: 'Help & Support',
    about: 'Messages members send from Help & Support in their profile Settings, and the phone, WhatsApp and email they see there. Matrimonial has its own page under Platform Matrimonial.',
    contactNote: 'Shown in Help & Support in the member’s Settings. Leave a box empty to hide it from members.',
    faqNote: 'Questions and answers members see at the bottom of Help & Support in their Settings.'
  },
  matrimonial: {
    service: matrimonialSupportService,
    title: 'Matrimonial Help & Support',
    about: 'Messages members send from Help & Support inside Matrimonial, and the phone, WhatsApp and email they see there.',
    contactNote: 'Shown only in Help & Support inside Matrimonial. Leave a box empty to hide it from members.',
    faqNote: 'Questions and answers members see at the bottom of Help & Support inside Matrimonial.'
  }
};

/**
 * Admin → Help & Support (source 'app') and Platform Matrimonial → Help & Support
 * (source 'matrimonial'): answer members' messages, set the contact details and questions they see.
 */
const SupportPage = ({ source = 'app' }) => {
  const desk = DESKS[source];
  const [tab, setTab] = useState('open');
  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2"><LifeBuoy className="text-brand-primary" /> {desk.title}</h1>
      <p className="text-sm text-slate-500 mt-1">{desk.about}</p>
      <div className="flex gap-2 my-5 overflow-x-auto">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 px-4 py-2 rounded-xl text-sm font-bold border ${tab === t.key ? 'bg-brand-primary text-white border-brand-primary' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'contact' && <ContactForm desk={desk} />}
      {tab === 'faqs' && <FaqForm desk={desk} />}
      {(tab === 'open' || tab === 'solved') && <RequestList key={tab} status={tab} service={desk.service} />}
    </div>
  );
};

const RequestList = ({ status, service }) => {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null); // { requests, total, pages }
  const [error, setError] = useState('');

  const load = useCallback(() => service.list(status, page)
    .then((d) => { setData(d); setError(''); })
    .catch((err) => setError(err.message)), [service, status, page]);
  useEffect(() => { load(); }, [load]);

  const onUpdated = (updated) => {
    notifyChanged();
    if (updated.status === status) {
      setData(d => ({ ...d, requests: d.requests.map(r => (r._id === updated._id ? updated : r)) }));
    } else if (data.requests.length === 1 && page > 1) {
      setPage(page - 1); // that was the last one on this page
    } else {
      load();
    }
  };

  if (error) {
    return (
      <div className="py-10 text-center">
        <p className="text-rose-600 font-semibold">{error}</p>
        <button onClick={load} className="mt-3 text-sm font-bold text-brand-primary">Try again</button>
      </div>
    );
  }
  if (!data) return <div className="py-16 flex justify-center text-slate-400"><Loader2 className="animate-spin" /></div>;
  if (data.requests.length === 0) {
    return (
      <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-slate-300">
        <CheckCircle2 size={36} className="mx-auto text-slate-300" />
        <p className="mt-3 font-bold text-slate-600">{status === 'open' ? 'No new messages' : 'No solved messages yet'}</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {data.requests.map(r => <RequestCard key={r._id} request={r} service={service} onUpdated={onUpdated} />)}
      {data.pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm font-bold text-slate-600">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-4 py-2 rounded-xl border border-slate-200 bg-white disabled:opacity-40">Previous</button>
          <span>Page {page} of {data.pages}</span>
          <button disabled={page >= data.pages} onClick={() => setPage(page + 1)} className="px-4 py-2 rounded-xl border border-slate-200 bg-white disabled:opacity-40">Next</button>
        </div>
      )}
    </div>
  );
};

const RequestCard = ({ request: r, service, onUpdated }) => {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const save = async (kind, body) => {
    setBusy(kind);
    setError('');
    try {
      const updated = await service.update(r._id, body);
      setReply('');
      setBusy('');
      onUpdated(updated);
    } catch (err) {
      setError(err.message);
      setBusy('');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-bold text-slate-800">{r.name}</p>
          <p className="text-xs text-slate-500">
            {r.phone && <a href={`tel:${r.phone}`} className="font-semibold text-brand-primary hover:underline">{r.phone}</a>}
            {r.phone && r.community && ' · '}{r.community}
          </p>
        </div>
        <p className="text-xs text-slate-400">{formatDateTime(r.createdAt)}</p>
      </div>
      <p className="mt-3 text-sm text-slate-700 whitespace-pre-line break-words">{r.message}</p>

      {r.replies.map((x, i) => (
        <div key={i} className="mt-3 ml-4 p-3 rounded-xl bg-purple-50 border border-purple-100">
          <p className="text-[11px] font-bold text-brand-primary">{x.by} · {formatDateTime(x.at)}</p>
          <p className="text-sm text-slate-700 whitespace-pre-line break-words">{x.text}</p>
        </div>
      ))}

      {r.status === 'solved' ? (
        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
          <span className="text-xs font-bold text-emerald-600 flex items-center gap-1"><CheckCircle2 size={14} /> Solved{r.solvedAt ? ` · ${formatDateTime(r.solvedAt)}` : ''}</span>
          <button disabled={!!busy} onClick={() => save('reopen', { status: 'open' })} className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 disabled:opacity-50"><RotateCcw size={13} /> Open again</button>
        </div>
      ) : (
        <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
          <textarea rows={2} maxLength={2000} value={reply} onChange={e => setReply(e.target.value)} placeholder="Write a reply to the member…" className={`${inputClass} resize-none`} />
          <div className="flex flex-wrap justify-end gap-2">
            <button disabled={!!busy || !reply.trim()} onClick={() => save('reply', { reply })} className="px-4 py-2 rounded-xl text-sm font-bold text-brand-primary border border-brand-primary/30 hover:bg-purple-50 flex items-center gap-1.5 disabled:opacity-40">
              {busy === 'reply' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send reply
            </button>
            <button disabled={!!busy} onClick={() => save('solve', { status: 'solved', ...(reply.trim() ? { reply } : {}) })} className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 disabled:opacity-50">
              {busy === 'solve' ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {reply.trim() ? 'Reply & mark solved' : 'Mark solved'}
            </button>
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-sm font-semibold text-rose-600">{error}</p>}
    </div>
  );
};

const CONTACT_FIELDS = [
  { key: 'phone', label: 'Phone number', icon: Phone, type: 'tel', placeholder: 'Helpline number', hint: 'Members tap it to call.' },
  { key: 'whatsapp', label: 'WhatsApp number', icon: MessageCircle, type: 'tel', placeholder: '10-digit WhatsApp number', hint: '+91 is added for you.' },
  { key: 'email', label: 'Email', icon: Mail, type: 'email', placeholder: 'Support email address' },
  { key: 'hours', label: 'Timings', icon: Clock, type: 'text', placeholder: 'e.g. Monday to Saturday, 10 AM - 7 PM', maxLength: 80 }
];

const ContactForm = ({ desk }) => {
  const { service } = desk;
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    service.getContact()
      .then((c) => { if (!cancelled) setForm({ ...EMPTY_CONTACT, ...c }); })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [service]);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      setForm({ ...EMPTY_CONTACT, ...(await service.saveContact(form)) });
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    // No empty form after a failed load: saving it would wipe the current details
    return error
      ? <p className="py-10 text-center text-rose-600 font-semibold">{error}</p>
      : <div className="py-16 flex justify-center text-slate-400"><Loader2 className="animate-spin" /></div>;
  }
  return (
    <form onSubmit={submit} noValidate className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4 max-w-xl">
      <p className="text-sm text-slate-500">{desk.contactNote}</p>
      {form.shared && (
        <p className="text-sm font-semibold text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
          Matrimonial has no details of its own yet, so members see the ones from the user profile Help &amp; Support. Change them here and press Save to make them separate.
        </p>
      )}
      {CONTACT_FIELDS.map(f => (
        <div key={f.key} className="space-y-1.5">
          <label htmlFor={`support-${f.key}`} className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5"><f.icon size={13} /> {f.label}</label>
          <input
            id={`support-${f.key}`}
            type={f.type}
            maxLength={f.maxLength}
            value={form[f.key]}
            placeholder={f.placeholder}
            onChange={e => { setForm({ ...form, [f.key]: e.target.value }); setSaved(false); setError(''); }}
            className={inputClass}
          />
          {f.hint && <p className="text-[11px] text-slate-400">{f.hint}</p>}
        </div>
      ))}
      {error && <p className="text-sm font-semibold text-rose-600">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-brand-primary flex items-center gap-2 disabled:opacity-60">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Save
        </button>
        {saved && <span className="text-sm font-semibold text-emerald-600">Saved. Members see this now.</span>}
      </div>
    </form>
  );
};

const MAX_FAQS = 30;
const iconButton = 'p-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30';

/** The FAQ list is edited as a whole: add, change, move, delete, then Save. */
const FaqForm = ({ desk }) => {
  const { service } = desk;
  const [faqs, setFaqs] = useState(null); // [{ id, question, answer }]
  const [status, setStatus] = useState(''); // '' | 'changed' | 'saving' | 'saved'
  const [error, setError] = useState('');

  const withIds = (list) => list.map(f => ({ ...f, id: crypto.randomUUID?.() || String(Math.random()) }));
  useEffect(() => {
    let cancelled = false;
    service.getFaqs()
      .then((list) => { if (!cancelled) setFaqs(withIds(list)); })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [service]);

  const change = (list) => { setFaqs(list); setStatus('changed'); setError(''); };
  const edit = (id, values) => change(faqs.map(f => (f.id === id ? { ...f, ...values } : f)));
  const move = (index, by) => {
    const list = [...faqs];
    [list[index], list[index + by]] = [list[index + by], list[index]];
    change(list);
  };

  const submit = async (e) => {
    e.preventDefault();
    setStatus('saving');
    setError('');
    try {
      setFaqs(withIds(await service.saveFaqs(faqs.map(({ question, answer }) => ({ question, answer })))));
      setStatus('saved');
    } catch (err) {
      setError(err.message);
      setStatus('changed');
    }
  };

  if (!faqs) {
    // No empty list after a failed load: saving it would delete the current questions
    return error
      ? <p className="py-10 text-center text-rose-600 font-semibold">{error}</p>
      : <div className="py-16 flex justify-center text-slate-400"><Loader2 className="animate-spin" /></div>;
  }
  const saving = status === 'saving';
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-slate-500">{desk.faqNote}</p>
      {faqs.length === 0 && <p className="py-8 text-center bg-white rounded-2xl border border-dashed border-slate-300 font-bold text-slate-500">No questions. Members don’t see this part.</p>}
      <fieldset disabled={saving} className="space-y-4">
        {faqs.map((f, i) => (
          <div key={f.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-black text-slate-700">Question {i + 1}</span>
              <div className="flex gap-1.5">
                <button type="button" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => move(i, -1)} className={iconButton}><ArrowUp size={15} /></button>
                <button type="button" aria-label="Move down" title="Move down" disabled={i === faqs.length - 1} onClick={() => move(i, 1)} className={iconButton}><ArrowDown size={15} /></button>
                <button type="button" aria-label="Delete" title="Delete" onClick={() => change(faqs.filter(x => x.id !== f.id))} className={`${iconButton} text-rose-600`}><Trash2 size={15} /></button>
              </div>
            </div>
            <input aria-label={`Question ${i + 1}`} maxLength={200} value={f.question} onChange={e => edit(f.id, { question: e.target.value })} placeholder="Question, e.g. How do I change my photo?" className={`${inputClass} font-semibold`} />
            <textarea aria-label={`Answer ${i + 1}`} rows={3} maxLength={1500} value={f.answer} onChange={e => edit(f.id, { answer: e.target.value })} placeholder="Answer" className={inputClass} />
          </div>
        ))}
        <button type="button" disabled={faqs.length >= MAX_FAQS} onClick={() => change([...faqs, ...withIds([{ question: '', answer: '' }])])} className="w-full py-3 rounded-2xl border border-dashed border-brand-primary/40 text-sm font-bold text-brand-primary hover:bg-purple-50 flex items-center justify-center gap-1.5 disabled:opacity-40"><Plus size={16} /> Add question</button>
      </fieldset>
      {error && <p className="text-sm font-semibold text-rose-600">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-brand-primary flex items-center gap-2 disabled:opacity-60">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Save
        </button>
        {status === 'saved' && <span className="text-sm font-semibold text-emerald-600">Saved. Members see this now.</span>}
        {status === 'changed' && <span className="text-sm font-semibold text-amber-600">Not saved yet. Press Save.</span>}
      </div>
    </form>
  );
};

export default SupportPage;
