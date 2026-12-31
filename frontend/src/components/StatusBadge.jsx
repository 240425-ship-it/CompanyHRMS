const toneByStatus = {
  present: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  completed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  valid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  online: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  synced: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'check in': 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'check out': 'bg-sky-50 text-sky-700 ring-sky-200',
  'standby (adms push)': 'bg-sky-50 text-sky-700 ring-sky-200',
  registered: 'bg-teal-50 text-teal-700 ring-teal-200',
  open: 'bg-teal-50 text-teal-700 ring-teal-200',
  scheduled: 'bg-sky-50 text-sky-700 ring-sky-200',
  upcoming: 'bg-sky-50 text-sky-700 ring-sky-200',
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  late: 'bg-amber-50 text-amber-800 ring-amber-200',
  'expiring soon': 'bg-amber-50 text-amber-800 ring-amber-200',
  'missed punch': 'bg-rose-50 text-rose-700 ring-rose-200',
  'manual punch': 'bg-amber-50 text-amber-800 ring-amber-200',
  'half-day': 'bg-orange-50 text-orange-700 ring-orange-200',
  'half day': 'bg-orange-50 text-orange-700 ring-orange-200',
  holiday: 'bg-purple-50 text-purple-700 ring-purple-200',
  weekend: 'bg-slate-100 text-slate-700 ring-slate-200',
  locked: 'bg-slate-800 text-white ring-slate-700',
  leave: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  absent: 'bg-rose-50 text-rose-700 ring-rose-200',
  offline: 'bg-rose-50 text-rose-700 ring-rose-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  inactive: 'bg-rose-50 text-rose-700 ring-rose-200',
  expired: 'bg-rose-50 text-rose-700 ring-rose-200',
  closed: 'bg-slate-100 text-slate-600 ring-slate-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
}

function StatusBadge({ status }) {
  const label = status || 'Unknown'
  const key = String(label).toLowerCase()
  const tone = toneByStatus[key] || 'bg-slate-100 text-slate-700 ring-slate-200'

  return (
    <span className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}>
      {label}
    </span>
  )
}

export default StatusBadge
