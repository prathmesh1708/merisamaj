import React from 'react';
import { motion } from 'framer-motion';
import { Users, ShieldCheck, Clock, ShieldBan, UserPlus, Activity } from 'lucide-react';

// onSelect(patch|null): clicking a card filters the list below to those users
// (patch = filter values to apply; null = a card with no list behind it)
export const UserAnalytics = ({ stats, onSelect, activeKey }) => {
  const [hint, setHint] = React.useState('');
  const monthStart = () => { const d = new Date(); d.setDate(1); const pad = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; };
  if (!stats) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-28 bg-gray-100 rounded-2xl animate-pulse" />
        ))}
      </div>
    );
  }

  const cards = [
    {
      title: 'Total Users', patch: {},
      value: stats.totalUsers ?? 0,
      icon: Users,
      color: 'from-indigo-500/15 to-blue-500/15',
      iconColor: 'text-indigo-500',
      bg: 'bg-indigo-50',
    },
    {
      title: 'Active Users', patch: { status: 'active' },
      value: stats.activeUsers ?? 0,
      icon: ShieldCheck,
      color: 'from-emerald-500/15 to-teal-500/15',
      iconColor: 'text-emerald-500',
      bg: 'bg-emerald-50',
    },
    {
      title: 'Pending Verification', patch: { verificationStatus: 'pending' },
      value: stats.pendingVerification ?? 0,
      icon: Clock,
      color: 'from-amber-500/15 to-orange-500/15',
      iconColor: 'text-amber-500',
      bg: 'bg-amber-50',
    },
    {
      title: 'Suspended', patch: { status: 'inactive' },
      value: stats.suspendedUsers ?? 0,
      icon: Activity,
      color: 'from-orange-500/15 to-red-500/15',
      iconColor: 'text-orange-500',
      bg: 'bg-orange-50',
    },
    {
      title: 'Blocked', patch: { status: 'blocked' },
      value: stats.blockedUsers ?? 0,
      icon: ShieldBan,
      color: 'from-rose-500/15 to-pink-500/15',
      iconColor: 'text-rose-500',
      bg: 'bg-rose-50',
    },
    {
      title: 'New This Month', patch: { dateFrom: monthStart() },
      value: stats.newUsersThisMonth ?? 0,
      icon: UserPlus,
      color: 'from-purple-500/15 to-violet-500/15',
      iconColor: 'text-purple-500',
      bg: 'bg-purple-50',
    },
    {
      title: 'Pending Complaints', patch: null, note: 'Complaints are not tracked in the user list yet.',
      value: stats.pendingComplaints ?? 0,
      icon: Clock,
      color: 'from-amber-500/15 to-yellow-500/15',
      iconColor: 'text-amber-600',
      bg: 'bg-amber-50',
    },
    {
      title: 'Transfer Requests', patch: null, note: 'Transfer requests are not tracked in the user list yet.',
      value: stats.pendingTransfers ?? 0,
      icon: Activity,
      color: 'from-blue-500/15 to-cyan-500/15',
      iconColor: 'text-blue-500',
      bg: 'bg-blue-50',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {cards.map((card, idx) => {
        const Icon = card.icon;
        return (
          <motion.button
            type="button"
            key={card.title}
            onClick={() => {
              if (card.patch) { setHint(''); onSelect?.(card.patch, card.title); }
              else setHint(card.note || '');
            }}
            aria-pressed={activeKey === card.title}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.05 }}
            className={`relative overflow-hidden bg-white rounded-2xl border p-5 shadow-sm text-left w-full cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] ${activeKey === card.title ? 'border-brand-primary ring-2 ring-brand-primary/20' : 'border-gray-100'}`}
          >
            <div className={`absolute -right-6 -top-6 w-20 h-20 rounded-full bg-gradient-to-br ${card.color} blur-2xl`} />
            <div className={`w-9 h-9 ${card.bg} rounded-xl flex items-center justify-center mb-3`}>
              <Icon size={18} className={card.iconColor} />
            </div>
            <p className="text-2xl font-black text-gray-900">{card.value.toLocaleString()}</p>
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mt-1">{card.title}</p>
          </motion.button>
        );
      })}
      {hint && <p className="col-span-full text-xs font-semibold text-gray-500">{hint}</p>}
    </div>
  );
};
