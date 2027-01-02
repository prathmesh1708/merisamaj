import React from 'react';

const managers = ['Self', 'Father', 'Mother', 'Brother', 'Sister', 'Other'];

export default function ProfileManagerSelect({ value, onChange }) {
  return (
    <label className="block">
      <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
        Profile managed by
      </span>
      <select
        value={value || ''}
        onChange={event => onChange(event.target.value)}
        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-rose-500"
      >
        <option value="">Select</option>
        {managers.map(role => <option key={role} value={role}>{role}</option>)}
      </select>
    </label>
  );
}
