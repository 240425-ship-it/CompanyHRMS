import { useEffect, useState } from 'react'
import { FileSpreadsheet, Printer, RefreshCw } from 'lucide-react'
import api, { downloadAuthorizedFile } from '../services/api'

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const STATUS_PILL_TONE = {
  P: 'bg-emerald-100 text-emerald-800',
  LT: 'bg-amber-100 text-amber-800',
  MP: 'bg-orange-100 text-orange-800',
  A: 'bg-rose-100 text-rose-800',
  HD: 'bg-orange-100 text-orange-800',
  L: 'bg-purple-100 text-purple-800',
  W: 'bg-sky-100 text-sky-800',
  H: 'bg-slate-200 text-slate-700',
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'EM'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function MonthlyTimesheetView({ employees = [], defaultEmployeeId = null, canPickEmployee = true }) {
  const [selectedEmpId, setSelectedEmpId] = useState(() =>
    defaultEmployeeId ? String(defaultEmployeeId) : (employees[0]?.id ? String(employees[0].id) : '')
  )
  const [month, setMonth] = useState(() => String(new Date().getMonth() + 1))
  const [year, setYear] = useState(() => String(new Date().getFullYear()))
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [reloadTick, setReloadTick] = useState(0)

  const activeEmployeeId = canPickEmployee
    ? (selectedEmpId || (employees[0]?.id ? String(employees[0].id) : ''))
    : String(defaultEmployeeId || '')

  useEffect(() => {
    if (!activeEmployeeId) return
    let active = true

    async function load() {
      try {
        const res = await api.get('/attendance/reports/monthly-timesheet', {
          params: { employee_id: activeEmployeeId, month, year },
        })
        if (!active) return
        setData(res.data)
        setError('')
      } catch (err) {
        if (active) setError(err.response?.data?.detail || 'Unable to load monthly timesheet.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [activeEmployeeId, month, year, reloadTick])

  const handleManualRefresh = () => {
    if (!activeEmployeeId) return
    setLoading(true)
    setReloadTick((t) => t + 1)
  }

  const handleExportExcel = async () => {
    if (!activeEmployeeId) return
    try {
      await downloadAuthorizedFile(
        '/attendance/reports/monthly-timesheet/export',
        `monthly_timesheet_${year}${String(month).padStart(2, '0')}.xlsx`,
        { employee_id: activeEmployeeId, month, year }
      )
    } catch {
      setError('Unable to export Excel monthly timesheet.')
    }
  }

  return (
    <div className="space-y-4">
      {/* Controls Bar (hidden when printing PDF) */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3 flex-1">
          {canPickEmployee && (
            <div className="min-w-[220px] flex-1 max-w-sm">
              <label className="mb-1 block text-xs font-medium text-slate-700">Employee *</label>
              <select
                value={activeEmployeeId}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                {employees.length === 0 && <option value="">No employees</option>}
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employee_id} — {emp.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Month</label>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              {MONTHS.map((mName, idx) => (
                <option key={mName} value={idx + 1}>
                  {mName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Year</label>
            <input
              type="number"
              min="2000"
              max="2100"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <button
            type="button"
            disabled={loading || !activeEmployeeId}
            onClick={handleManualRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!data}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <FileSpreadsheet size={15} className="text-emerald-700" />
            Export Excel (.xlsx)
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Printer size={15} />
            Print / Save PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Generating monthly timesheet...
        </div>
      ) : !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Select an employee to view their 1–31 day monthly timesheet.
        </div>
      ) : (
        <div className="print-area rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          {/* Header Row */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-sm font-bold text-emerald-800">
                CH
              </div>
              <div>
                <h2 className="text-lg font-bold text-emerald-800 leading-tight">
                  Monthly timesheet
                </h2>
                <p className="text-xs text-slate-600">{data.month_label}</p>
              </div>
            </div>

            <div className="text-right text-xs text-slate-600 leading-snug">
              <p className="font-semibold text-emerald-800">CompanyHRMS</p>
              <p className="tabular-nums">
                {new Date(data.generated_at).toLocaleString()} · {data.generated_by}
              </p>
              <p className="font-mono text-[11px] text-slate-500">{data.document_ref}</p>
            </div>
          </div>

          {/* Employee Metadata Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 grid grid-cols-1 md:grid-cols-12 gap-3 items-center text-xs">
            <div className="md:col-span-4 flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">
                {getInitials(data.employee_name)}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">{data.employee_name}</p>
                <p className="text-slate-600">
                  Employee ID: <strong className="font-mono text-slate-900">{data.employee_code}</strong>
                </p>
                <p className="text-slate-600">
                  Designation: <strong className="text-slate-900">{data.designation || '—'}</strong>
                </p>
              </div>
            </div>

            <div className="md:col-span-3 space-y-0.5 text-slate-600">
              <p>Department: <strong className="text-slate-900">{data.department_name || 'Unassigned'}</strong></p>
              <p>Branch: <strong className="text-slate-900">{data.branch_name || '—'}</strong></p>
              <p>National / ID No: <strong className="font-mono text-slate-900">{data.national_id || '—'}</strong></p>
            </div>

            <div className="md:col-span-4 space-y-0.5 text-slate-600">
              <p className="tabular-nums">
                Attendance period:{' '}
                <strong className="text-slate-900">
                  {data.period_start} – {data.period_end}
                </strong>
              </p>
              <p>Calendar: <strong className="text-slate-900">{data.calendar_days} Days</strong></p>
              <p className="truncate" title={data.timetable_label || ''}>
                Timetable: <strong className="text-slate-900">{data.timetable_label || 'Standard'}</strong>
              </p>
            </div>

            <div className="md:col-span-1 flex md:justify-end">
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                  data.month_status === 'Month locked'
                    ? 'bg-slate-800 text-white'
                    : data.month_status === 'Month completed'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-sky-100 text-sky-800'
                }`}
              >
                {data.month_status}
              </span>
            </div>
          </div>

          {/* 1..31 Day Matrix */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-center border-collapse text-[11px] tabular-nums">
              <thead>
                <tr className="bg-emerald-50/70 border-b border-slate-200 font-bold text-emerald-900">
                  <th className="sticky left-0 z-10 bg-emerald-50 px-2.5 py-2 text-left min-w-[78px] border-r border-slate-200">
                    Date
                  </th>
                  {data.days.map((d) => (
                    <th key={d.day} className="px-1.5 py-2 min-w-[34px]">
                      {d.day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="bg-slate-50/60 text-slate-600">
                  <td className="sticky left-0 bg-slate-50 px-2.5 py-1.5 text-left font-medium border-r border-slate-200">
                    Day
                  </td>
                  {data.days.map((d) => (
                    <td key={d.day} className="px-1 py-1.5">
                      {d.weekday}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="sticky left-0 bg-white px-2.5 py-1.5 text-left font-medium text-slate-700 border-r border-slate-200">
                    Check in
                  </td>
                  {data.days.map((d) => (
                    <td key={d.day} className="px-1 py-1.5 text-slate-800">
                      {d.check_in ? (
                        <span title={d.is_manual_punch ? 'Manual Punch' : undefined}>
                          {d.check_in}
                          {d.is_manual_punch && (
                            <sup className="ml-0.5 font-bold text-amber-700">*</sup>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  ))}
                </tr>

                <tr className="bg-slate-50/40">
                  <td className="sticky left-0 bg-slate-50 px-2.5 py-1.5 text-left font-medium text-slate-600 border-r border-slate-200">
                    Break out
                  </td>
                  {data.days.map((d) => (
                    <td key={d.day} className="px-1 py-1.5 text-slate-600">
                      {d.break_out || <span className="text-slate-400">-</span>}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="sticky left-0 bg-white px-2.5 py-1.5 text-left font-medium text-slate-600 border-r border-slate-200">
                    Break in
                  </td>
                  {data.days.map((d) => (
                    <td key={d.day} className="px-1 py-1.5 text-slate-600">
                      {d.break_in || <span className="text-slate-400">-</span>}
                    </td>
                  ))}
                </tr>

                <tr className="bg-slate-50/40">
                  <td className="sticky left-0 bg-slate-50 px-2.5 py-1.5 text-left font-medium text-slate-700 border-r border-slate-200">
                    Check out
                  </td>
                  {data.days.map((d) => (
                    <td key={d.day} className="px-1 py-1.5 text-slate-800">
                      {d.check_out || <span className="text-slate-400">-</span>}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="sticky left-0 bg-white px-2.5 py-1.5 text-left font-bold text-slate-800 border-r border-slate-200">
                    Worked
                  </td>
                  {data.days.map((d) => (
                    <td key={d.day} className="px-1 py-1.5 font-semibold text-slate-900">
                      {d.worked_hhmm || <span className="font-normal text-slate-400">-</span>}
                    </td>
                  ))}
                </tr>

                <tr className="bg-slate-50/40">
                  <td className="sticky left-0 bg-slate-50 px-2.5 py-1.5 text-left font-medium text-slate-600 border-r border-slate-200">
                    Late
                  </td>
                  {data.days.map((d) => (
                    <td key={d.day} className="px-1 py-1.5 text-amber-800">
                      {d.late_hhmm || <span className="text-slate-400">-</span>}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="sticky left-0 bg-white px-2.5 py-1.5 text-left font-medium text-slate-600 border-r border-slate-200">
                    Left early
                  </td>
                  {data.days.map((d) => (
                    <td key={d.day} className="px-1 py-1.5 text-orange-800">
                      {d.early_out_hhmm || <span className="text-slate-400">-</span>}
                    </td>
                  ))}
                </tr>

                <tr className="bg-slate-50/40">
                  <td className="sticky left-0 bg-slate-50 px-2.5 py-1.5 text-left font-medium text-slate-600 border-r border-slate-200">
                    Overtime
                  </td>
                  {data.days.map((d) => (
                    <td key={d.day} className="px-1 py-1.5 text-sky-800 font-medium">
                      {d.overtime_hhmm || <span className="font-normal text-slate-400">-</span>}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="sticky left-0 bg-white px-2.5 py-2 text-left font-semibold text-slate-800 border-r border-slate-200">
                    Status
                  </td>
                  {data.days.map((d) => (
                    <td key={d.day} className="px-0.5 py-1.5">
                      {d.status_code ? (
                        <span
                          title={d.is_manual_punch ? `${d.status_label} (Manual Punch)` : d.status_label}
                          className={`inline-flex h-5 min-w-[22px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                            STATUS_PILL_TONE[d.status_code] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {d.status_code}
                        </span>
                      ) : null}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Footer Summary Pills + Signature Block */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-1">
            <div className="lg:col-span-7 space-y-2">
              <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-semibold text-emerald-800">
                  Present: {data.totals.present_days}
                </span>
                <span className="rounded-full bg-sky-100 px-2.5 py-1 font-semibold text-sky-800">
                  Day off: {data.totals.day_off_days}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                  Holiday: {data.totals.holiday_days}
                </span>
                <span className="rounded-full bg-rose-100 px-2.5 py-1 font-semibold text-rose-800">
                  Absent: {data.totals.absent_days}
                </span>
                <span className="rounded-full bg-purple-100 px-2.5 py-1 font-semibold text-purple-800">
                  Leave: {data.totals.leave_days}
                </span>
                <span className="rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800">
                  Late days: {data.totals.late_days}
                </span>
                <span className="rounded-full bg-orange-100 px-2.5 py-1 font-semibold text-orange-800">
                  Missing punches: {data.totals.missing_punches}
                </span>
                {data.totals.manual_punches > 0 && (
                  <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-1 font-semibold text-amber-900">
                    Manual punches (*): {data.totals.manual_punches}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                <span className="rounded-full bg-sky-100 px-2.5 py-1 font-semibold text-sky-900">
                  Total worked: {data.totals.total_worked_hhmm}
                </span>
                <span className="rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-900">
                  Total late: {data.totals.total_late_hhmm}
                </span>
                <span className="rounded-full bg-orange-100 px-2.5 py-1 font-semibold text-orange-900">
                  Total left early: {data.totals.total_early_out_hhmm}
                </span>
                <span className="rounded-full bg-purple-100 px-2.5 py-1 font-semibold text-purple-900">
                  Total overtime: {data.totals.total_overtime_hhmm}
                </span>
              </div>

              <p className="text-[11px] text-slate-500">
                Codes: P present, LT late, MP missing punch, A absent, HD half-day, L on leave, W day off, H holiday, * manual punch entry
              </p>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 px-4 py-3 text-xs text-slate-600 space-y-3">
              <div>Employee signature: ________________________________________</div>
              <div className="flex items-center justify-between gap-2">
                <span>HR / Manager approval: ________________________</span>
                <span>Date: ____ / ____ / ________</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default MonthlyTimesheetView
