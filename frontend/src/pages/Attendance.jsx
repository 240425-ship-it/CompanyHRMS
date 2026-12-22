import { useEffect, useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, Clock, Search } from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import StatusBadge from '../components/StatusBadge'
import api from '../services/api'
import { getCurrentSessionUser } from '../utils/auth'

const STATUS_OPTIONS = ['Present', 'Late', 'Half-Day', 'Absent', 'Leave']

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function nowTimeHms() {
  return new Date().toTimeString().slice(0, 8)
}

function Attendance() {
  const session = getCurrentSessionUser()
  const isAdminOrHr = ['Admin', 'HR'].includes(session?.role)
  const myEmpId = session?.employeeId

  const [records, setRecords] = useState([])
  const [employees, setEmployees] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const [dateFilter, setDateFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')

  const [modalMode, setModalMode] = useState(null) // 'create' | 'edit' | null
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    employee_id: myEmpId ? String(myEmpId) : '1',
    attendance_date: todayIso(),
    status: 'Present',
    check_in: '09:00:00',
    check_out: '18:00:00',
    remarks: '',
  })
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const refreshAttendance = async () => {
    if (isAdminOrHr) {
      const [attRes, empRes] = await Promise.all([
        api.get('/attendance/'),
        api.get('/employees/'),
      ])
      setRecords(Array.isArray(attRes.data) ? attRes.data : attRes.data.attendance || [])
      setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
    } else if (myEmpId) {
      const [attRes, sumRes] = await Promise.all([
        api.get(`/attendance/employee/${myEmpId}`),
        api.get(`/attendance/summary/${myEmpId}`),
      ])
      setRecords(Array.isArray(attRes.data) ? attRes.data : [])
      setSummary(sumRes.data)
    }
  }

  useEffect(() => {
    let active = true

    async function load() {
      try {
        if (isAdminOrHr) {
          const [attRes, empRes] = await Promise.all([
            api.get('/attendance/'),
            api.get('/employees/'),
          ])
          if (!active) return
          setRecords(Array.isArray(attRes.data) ? attRes.data : attRes.data.attendance || [])
          setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
        } else if (myEmpId) {
          const [attRes, sumRes] = await Promise.all([
            api.get(`/attendance/employee/${myEmpId}`),
            api.get(`/attendance/summary/${myEmpId}`),
          ])
          if (!active) return
          setRecords(Array.isArray(attRes.data) ? attRes.data : [])
          setSummary(sumRes.data)
        }
      } catch {
        if (active) setError('Unable to load attendance records.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [isAdminOrHr, myEmpId])

  const employeeMap = useMemo(() => {
    const map = new Map()
    for (const emp of employees) {
      map.set(emp.id, emp)
    }
    return map
  }, [employees])

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      if (dateFilter && r.attendance_date !== dateFilter) return false
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (q) {
        const emp = employeeMap.get(r.employee_id)
        const name = (emp?.name || '').toLowerCase()
        const code = (emp?.employee_id || '').toLowerCase()
        if (!name.includes(q) && !code.includes(q) && !String(r.employee_id).includes(q)) {
          return false
        }
      }
      return true
    })
  }, [records, dateFilter, statusFilter, search, employeeMap])

  const stats = useMemo(() => {
    if (summary) {
      return {
        total: summary.total_records,
        present: summary.present_days,
        absent: summary.absent_days,
        leave: summary.leave_days,
      }
    }
    return {
      total: records.length,
      present: records.filter((r) => r.status === 'Present').length,
      absent: records.filter((r) => r.status === 'Absent').length,
      leave: records.filter((r) => r.status === 'Leave').length,
    }
  }, [records, summary])

  const openCreate = () => {
    setEditing(null)
    setForm({
      employee_id: isAdminOrHr ? String(employees[0]?.id || 1) : String(myEmpId || 1),
      attendance_date: todayIso(),
      status: 'Present',
      check_in: '09:00:00',
      check_out: '18:00:00',
      remarks: '',
    })
    setFormError('')
    setModalMode('create')
  }

  const openEdit = (rec) => {
    setEditing(rec)
    setForm({
      employee_id: String(rec.employee_id),
      attendance_date: rec.attendance_date,
      status: rec.status,
      check_in: rec.check_in || '',
      check_out: rec.check_out || '',
      remarks: rec.remarks || '',
    })
    setFormError('')
    setModalMode('edit')
  }

  const handleQuickCheckIn = async () => {
    if (!myEmpId) return
    setSaving(true)
    setError('')
    try {
      const today = todayIso()
      const existingToday = records.find((r) => r.attendance_date === today)
      if (!existingToday) {
        await api.post('/attendance/', {
          employee_id: myEmpId,
          attendance_date: today,
          status: 'Present',
          check_in: nowTimeHms(),
          check_out: null,
          remarks: 'Self check-in',
        })
        setFeedback('Checked in for today.')
      } else {
        await api.put(`/attendance/${existingToday.id}`, {
          employee_id: myEmpId,
          attendance_date: today,
          status: existingToday.status,
          check_in: existingToday.check_in || '09:00:00',
          check_out: nowTimeHms(),
          remarks: existingToday.remarks || 'Self check-out',
        })
        setFeedback('Check-out time recorded for today.')
      }
      await refreshAttendance()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to log attendance.')
    } finally {
      setSaving(false)
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!form.employee_id || !form.attendance_date) {
      setFormError('Employee and date are required.')
      return
    }
    if (form.check_in && form.check_out && form.check_out <= form.check_in) {
      setFormError('Check-out time must be later than check-in time.')
      return
    }

    setSaving(true)

    const payload = {
      employee_id: Number(form.employee_id),
      attendance_date: form.attendance_date,
      status: form.status,
      check_in: form.check_in || null,
      check_out: form.check_out || null,
      remarks: form.remarks || null,
    }

    try {
      if (modalMode === 'create') {
        await api.post('/attendance/', payload)
        setFeedback('Attendance recorded.')
      } else if (modalMode === 'edit' && editing) {
        await api.put(`/attendance/${editing.id}`, payload)
        setFeedback('Attendance updated.')
      }
      await refreshAttendance()
      setModalMode(null)
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to save attendance.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await api.delete(`/attendance/${id}`)
      setFeedback('Attendance record removed.')
      await refreshAttendance()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete record.')
    }
  }

  const myTodayRecord = !isAdminOrHr ? records.find((r) => r.attendance_date === todayIso()) : null

  return (
    <AppShell
      title="Attendance"
      subtitle={isAdminOrHr ? 'Daily attendance logs and check-in tracking' : 'Your attendance history and daily check-in'}
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            {isAdminOrHr && (
              <div className="relative min-w-[200px] max-w-xs flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by employee..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
            )}

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="all">All statuses</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            {(dateFilter || statusFilter !== 'all' || search) && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter('')
                  setStatusFilter('all')
                  setSearch('')
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isAdminOrHr && myEmpId && (
              <button
                type="button"
                disabled={saving}
                onClick={handleQuickCheckIn}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Clock size={15} />
                {myTodayRecord ? 'Log check-out' : 'Check in now'}
              </button>
            )}

            {isAdminOrHr && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <Plus size={16} />
                Mark attendance
              </button>
            )}
          </div>
        </div>
      }
    >
      {feedback && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="text-xs font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          ['Total Logs', stats.total, 'text-slate-900'],
          ['Present', stats.present, 'text-emerald-700'],
          ['Absent', stats.absent, 'text-rose-700'],
          ['On Leave', stats.leave, 'text-indigo-700'],
        ].map(([label, val, tone]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className={`mt-1.5 text-2xl font-bold tabular-nums ${tone}`}>{val}</p>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <p className="p-8 text-sm text-slate-500">Loading attendance logs...</p>
        ) : filteredRecords.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No attendance records match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Check In</th>
                  <th className="px-4 py-3">Check Out</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Remarks</th>
                  {isAdminOrHr && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((rec) => {
                  const emp = employeeMap.get(rec.employee_id)
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {emp ? emp.name : `Employee #${rec.employee_id}`}
                        </p>
                        {emp && (
                          <p className="font-mono text-xs text-slate-500">{emp.employee_id}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-700">{rec.attendance_date}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">{rec.check_in || '—'}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">{rec.check_out || '—'}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={rec.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-600">{rec.remarks || '—'}</td>
                      {isAdminOrHr && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(rec)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                              title="Edit"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(rec.id)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                              title="Delete"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Mark / Edit Attendance Modal */}
      <Modal
        open={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={modalMode === 'create' ? 'Mark attendance' : 'Edit attendance'}
        size="sm"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Employee *</label>
            <select
              value={form.employee_id}
              onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              {employees.slice(0, 100).map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employee_id} — {emp.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Date *</label>
              <input
                type="date"
                required
                value={form.attendance_date}
                onChange={(e) => setForm({ ...form, attendance_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Status *</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Check In</label>
              <input
                type="time"
                step="1"
                value={form.check_in}
                onChange={(e) => setForm({ ...form, check_in: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Check Out</label>
              <input
                type="time"
                step="1"
                value={form.check_out}
                onChange={(e) => setForm({ ...form, check_out: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Remarks</label>
            <input
              type="text"
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              placeholder="Optional note"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalMode(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save attendance'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  )
}

export default Attendance
