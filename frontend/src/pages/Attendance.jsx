import { useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Pencil,
  Trash2,
  Clock,
  Search,
  Download,
  FileSpreadsheet,
  Printer,
  CalendarClock,
  Layers,
  BarChart3,
  Users,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import StatusBadge from '../components/StatusBadge'
import api, { downloadAuthorizedFile } from '../services/api'
import { getCurrentSessionUser } from '../utils/auth'

const STATUS_OPTIONS = ['Present', 'Late', 'Half-Day', 'Absent', 'Leave']
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function monthStartIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

function nowTimeHms() {
  return new Date().toTimeString().slice(0, 8)
}

function formatDurationMinutes(mins) {
  if (mins == null) return '—'
  const hrs = Math.floor(mins / 60)
  const rem = mins % 60
  return `${hrs}h ${String(rem).padStart(2, '0')}m`
}

const EMPTY_TIMETABLE = {
  code: '',
  name: '',
  check_in_time: '09:00',
  check_out_time: '18:00',
  grace_late_minutes: '15',
  early_leave_minutes: '15',
  break_minutes: '60',
  work_hours_target: '8',
  overtime_after_minutes: '30',
  is_overnight: false,
  description: '',
}

const EMPTY_SHIFT = {
  shift_code: '',
  shift_name: '',
  timetable_id: '',
  work_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  is_default: false,
  description: '',
}

function Attendance() {
  const session = getCurrentSessionUser()
  const isAdminOrHr = ['Admin', 'HR'].includes(session?.role)
  const myEmpId = session?.employeeId

  const [activeTab, setActiveTab] = useState('logs') // 'logs' | 'shifts' | 'reports'
  const [records, setRecords] = useState([])
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [timetables, setTimetables] = useState([])
  const [shifts, setShifts] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  // Daily log filters
  const [dateFilter, setDateFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [search, setSearch] = useState('')

  // Attendance log modal
  const [modalMode, setModalMode] = useState(null) // 'create' | 'edit' | null
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    employee_id: myEmpId ? String(myEmpId) : '1',
    attendance_date: todayIso(),
    status: 'Present',
    check_in: '09:00:00',
    check_out: '18:00:00',
    shift_id: '',
    remarks: '',
  })
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  // Timetable modal
  const [ttModal, setTtModal] = useState(null) // 'create' | 'edit' | null
  const [editingTt, setEditingTt] = useState(null)
  const [ttForm, setTtForm] = useState(EMPTY_TIMETABLE)
  const [ttError, setTtError] = useState('')

  // Shift modal & assignment modal
  const [shiftModal, setShiftModal] = useState(null) // 'create' | 'edit' | null
  const [editingShift, setEditingShift] = useState(null)
  const [shiftForm, setShiftForm] = useState(EMPTY_SHIFT)
  const [shiftError, setShiftError] = useState('')
  const [assignShiftTarget, setAssignShiftTarget] = useState(null)
  const [assignSelectedIds, setAssignSelectedIds] = useState([])
  const [assignSearch, setAssignSearch] = useState('')

  // Reports tab state
  const [reportFilters, setReportFilters] = useState({
    start_date: monthStartIso(),
    end_date: todayIso(),
    department_id: '',
    branch_area: '',
    shift_id: '',
    status: 'all',
  })
  const [reportData, setReportData] = useState(null)
  const [reportLoading, setReportLoading] = useState(false)

  const refreshAttendance = async () => {
    if (isAdminOrHr) {
      const [attRes, empRes, deptRes, ttRes, shiftRes] = await Promise.all([
        api.get('/attendance/'),
        api.get('/employees/'),
        api.get('/departments/'),
        api.get('/attendance/timetables'),
        api.get('/attendance/shifts'),
      ])
      setRecords(Array.isArray(attRes.data) ? attRes.data : attRes.data.attendance || [])
      setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
      setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.departments || [])
      setTimetables(Array.isArray(ttRes.data) ? ttRes.data : [])
      setShifts(Array.isArray(shiftRes.data) ? shiftRes.data : [])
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
          const [attRes, empRes, deptRes, ttRes, shiftRes] = await Promise.all([
            api.get('/attendance/'),
            api.get('/employees/'),
            api.get('/departments/'),
            api.get('/attendance/timetables'),
            api.get('/attendance/shifts'),
          ])
          if (!active) return
          setRecords(Array.isArray(attRes.data) ? attRes.data : attRes.data.attendance || [])
          setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
          setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.departments || [])
          setTimetables(Array.isArray(ttRes.data) ? ttRes.data : [])
          setShifts(Array.isArray(shiftRes.data) ? shiftRes.data : [])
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

  const loadDetailedReport = async (filtersOverride = reportFilters) => {
    setReportLoading(true)
    setError('')
    try {
      const params = {}
      if (filtersOverride.start_date) params.start_date = filtersOverride.start_date
      if (filtersOverride.end_date) params.end_date = filtersOverride.end_date
      if (filtersOverride.department_id) params.department_id = filtersOverride.department_id
      if (filtersOverride.branch_area) params.branch_area = filtersOverride.branch_area
      if (filtersOverride.shift_id) params.shift_id = filtersOverride.shift_id
      if (filtersOverride.status && filtersOverride.status !== 'all') {
        params.status = filtersOverride.status
      }

      const res = await api.get('/attendance/reports/detailed', { params })
      setReportData(res.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to generate attendance report.')
    } finally {
      setReportLoading(false)
    }
  }

  const employeeMap = useMemo(() => {
    const map = new Map()
    for (const emp of employees) {
      map.set(emp.id, emp)
    }
    return map
  }, [employees])

  const branchOptions = useMemo(() => {
    const set = new Set()
    for (const emp of employees) {
      if (emp.branch_area && emp.branch_area.trim()) {
        set.add(emp.branch_area.trim())
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [employees])

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      if (dateFilter && r.attendance_date !== dateFilter) return false
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (sourceFilter !== 'all' && (r.source || 'Manual') !== sourceFilter) return false
      if (q) {
        const emp = employeeMap.get(r.employee_id)
        const name = (r.employee_name || emp?.name || '').toLowerCase()
        const code = (r.employee_code || emp?.employee_id || '').toLowerCase()
        const branch = (r.branch_area || emp?.branch_area || '').toLowerCase()
        if (
          !name.includes(q) &&
          !code.includes(q) &&
          !branch.includes(q) &&
          !String(r.employee_id).includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [records, dateFilter, statusFilter, sourceFilter, search, employeeMap])

  const stats = useMemo(() => {
    if (summary) {
      return {
        total: summary.total_records,
        present: summary.present_days,
        late: records.filter((r) => r.status === 'Late').length,
        absent: summary.absent_days,
        leave: summary.leave_days,
      }
    }
    return {
      total: records.length,
      present: records.filter((r) => r.status === 'Present').length,
      late: records.filter((r) => r.status === 'Late').length,
      absent: records.filter((r) => r.status === 'Absent').length,
      leave: records.filter((r) => r.status === 'Leave').length,
    }
  }, [records, summary])

  // Daily Attendance Actions
  const openCreate = () => {
    const firstEmp = employees[0]
    setEditing(null)
    setForm({
      employee_id: isAdminOrHr ? String(firstEmp?.id || 1) : String(myEmpId || 1),
      attendance_date: todayIso(),
      status: 'Present',
      check_in: '09:00:00',
      check_out: '18:00:00',
      shift_id: firstEmp?.shift_id ? String(firstEmp.shift_id) : '',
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
      shift_id: rec.shift_id ? String(rec.shift_id) : '',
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
          source: 'Self Check-In',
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
          source: existingToday.source || 'Self Check-In',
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
      shift_id: form.shift_id ? Number(form.shift_id) : null,
      source: 'Manual',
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

  // Timetable Actions
  const openCreateTimetable = () => {
    setEditingTt(null)
    setTtForm({
      ...EMPTY_TIMETABLE,
      code: `TT-${String(timetables.length + 1).padStart(2, '0')}`,
    })
    setTtError('')
    setTtModal('create')
  }

  const openEditTimetable = (tt) => {
    setEditingTt(tt)
    setTtForm({
      code: tt.code,
      name: tt.name,
      check_in_time: (tt.check_in_time || '09:00:00').slice(0, 5),
      check_out_time: (tt.check_out_time || '18:00:00').slice(0, 5),
      grace_late_minutes: String(tt.grace_late_minutes ?? 15),
      early_leave_minutes: String(tt.early_leave_minutes ?? 15),
      break_minutes: String(tt.break_minutes ?? 60),
      work_hours_target: String(tt.work_hours_target ?? 8),
      overtime_after_minutes: String(tt.overtime_after_minutes ?? 30),
      is_overnight: Boolean(tt.is_overnight),
      description: tt.description || '',
    })
    setTtError('')
    setTtModal('edit')
  }

  const handleSaveTimetable = async (e) => {
    e.preventDefault()
    setTtError('')
    setSaving(true)
    const toHms = (t) => (t.length === 5 ? `${t}:00` : t)
    const payload = {
      code: ttForm.code.trim(),
      name: ttForm.name.trim(),
      check_in_time: toHms(ttForm.check_in_time),
      check_out_time: toHms(ttForm.check_out_time),
      grace_late_minutes: Number(ttForm.grace_late_minutes || 0),
      early_leave_minutes: Number(ttForm.early_leave_minutes || 0),
      break_minutes: Number(ttForm.break_minutes || 0),
      work_hours_target: Number(ttForm.work_hours_target || 8),
      overtime_after_minutes: Number(ttForm.overtime_after_minutes || 0),
      is_overnight: Boolean(ttForm.is_overnight),
      description: ttForm.description.trim() || null,
    }
    try {
      if (ttModal === 'create') {
        await api.post('/attendance/timetables', payload)
        setFeedback(`Timetable "${payload.name}" created.`)
      } else if (ttModal === 'edit' && editingTt) {
        await api.put(`/attendance/timetables/${editingTt.id}`, payload)
        setFeedback(`Timetable "${payload.name}" updated.`)
      }
      await refreshAttendance()
      setTtModal(null)
    } catch (err) {
      setTtError(err.response?.data?.detail || 'Unable to save timetable.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteTimetable = async (id) => {
    try {
      await api.delete(`/attendance/timetables/${id}`)
      setFeedback('Timetable deleted.')
      await refreshAttendance()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete timetable.')
    }
  }

  // Shift Actions
  const openCreateShift = () => {
    setEditingShift(null)
    setShiftForm({
      ...EMPTY_SHIFT,
      shift_code: `SH-${String(shifts.length + 1).padStart(2, '0')}`,
      timetable_id: timetables[0]?.id ? String(timetables[0].id) : '',
    })
    setShiftError('')
    setShiftModal('create')
  }

  const openEditShift = (sh) => {
    setEditingShift(sh)
    setShiftForm({
      shift_code: sh.shift_code,
      shift_name: sh.shift_name,
      timetable_id: String(sh.timetable_id),
      work_days: (sh.work_days || 'Mon,Tue,Wed,Thu,Fri').split(',').map((d) => d.trim()).filter(Boolean),
      is_default: Boolean(sh.is_default),
      description: sh.description || '',
    })
    setShiftError('')
    setShiftModal('edit')
  }

  const toggleWorkDay = (day) => {
    setShiftForm((prev) => {
      const exists = prev.work_days.includes(day)
      const next = exists
        ? prev.work_days.filter((d) => d !== day)
        : [...prev.work_days, day]
      return { ...prev, work_days: next }
    })
  }

  const handleSaveShift = async (e) => {
    e.preventDefault()
    setShiftError('')
    if (!shiftForm.timetable_id) {
      setShiftError('Create or select a timetable first.')
      return
    }
    setSaving(true)
    const payload = {
      shift_code: shiftForm.shift_code.trim(),
      shift_name: shiftForm.shift_name.trim(),
      timetable_id: Number(shiftForm.timetable_id),
      work_days: shiftForm.work_days.length > 0 ? shiftForm.work_days.join(',') : 'Mon,Tue,Wed,Thu,Fri',
      is_default: Boolean(shiftForm.is_default),
      description: shiftForm.description.trim() || null,
    }
    try {
      if (shiftModal === 'create') {
        await api.post('/attendance/shifts', payload)
        setFeedback(`Shift "${payload.shift_name}" created.`)
      } else if (shiftModal === 'edit' && editingShift) {
        await api.put(`/attendance/shifts/${editingShift.id}`, payload)
        setFeedback(`Shift "${payload.shift_name}" updated.`)
      }
      await refreshAttendance()
      setShiftModal(null)
    } catch (err) {
      setShiftError(err.response?.data?.detail || 'Unable to save shift.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteShift = async (id) => {
    try {
      await api.delete(`/attendance/shifts/${id}`)
      setFeedback('Shift deleted.')
      await refreshAttendance()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete shift.')
    }
  }

  const openAssignModal = (shift) => {
    setAssignShiftTarget(shift)
    setAssignSelectedIds(
      employees.filter((e) => e.shift_id === shift.id).map((e) => e.id)
    )
    setAssignSearch('')
  }

  const handleAssignShift = async (e) => {
    e.preventDefault()
    if (!assignShiftTarget || assignSelectedIds.length === 0) return
    setSaving(true)
    try {
      const res = await api.post(`/attendance/shifts/${assignShiftTarget.id}/assign`, {
        employee_ids: assignSelectedIds,
      })
      setFeedback(res.data.message || 'Shift assigned to selected employees.')
      await refreshAttendance()
      setAssignShiftTarget(null)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to assign shift.')
    } finally {
      setSaving(false)
    }
  }

  const handleExportReport = async (format) => {
    try {
      const params = { format }
      if (reportFilters.start_date) params.start_date = reportFilters.start_date
      if (reportFilters.end_date) params.end_date = reportFilters.end_date
      if (reportFilters.department_id) params.department_id = reportFilters.department_id
      if (reportFilters.branch_area) params.branch_area = reportFilters.branch_area
      if (reportFilters.shift_id) params.shift_id = reportFilters.shift_id
      if (reportFilters.status && reportFilters.status !== 'all') {
        params.status = reportFilters.status
      }
      await downloadAuthorizedFile(
        '/attendance/reports/export',
        `attendance_report.${format}`,
        params
      )
    } catch {
      setError(`Unable to export ${format.toUpperCase()} attendance report.`)
    }
  }

  const myTodayRecord = !isAdminOrHr ? records.find((r) => r.attendance_date === todayIso()) : null

  const reportTotals = useMemo(() => {
    const rows = reportData?.summary_rows || []
    return {
      employees: rows.length,
      records: reportData?.total_records || 0,
      workedHours: rows.reduce((acc, r) => acc + Number(r.total_worked_hours || 0), 0).toFixed(1),
      lateMinutes: rows.reduce((acc, r) => acc + Number(r.total_late_minutes || 0), 0),
      otHours: rows.reduce((acc, r) => acc + Number(r.total_overtime_hours || 0), 0).toFixed(1),
    }
  }, [reportData])

  return (
    <AppShell
      title="Attendance"
      subtitle={
        isAdminOrHr
          ? 'Daily logs, biometric sync results, shifts, timetables, and exportable reports'
          : 'Your attendance history and daily check-in'
      }
      actions={
        isAdminOrHr ? (
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            {/* Sub-navigation Tabs */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
              {[
                { id: 'logs', label: 'Daily Logs', icon: Clock },
                { id: 'shifts', label: 'Shifts & Timetables', icon: CalendarClock },
                { id: 'reports', label: 'Reports & Export', icon: BarChart3 },
              ].map((tab) => {
                const Icon = tab.icon
                const active = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id)
                      if (tab.id === 'reports' && reportData === null && !reportLoading) {
                        loadDetailedReport()
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium transition ${
                      active
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon size={15} />
                    <span>{tab.label}</span>
                  </button>
                )
              })}
            </div>

            {activeTab === 'logs' && (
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
        ) : (
          myEmpId && (
            <div className="flex justify-end w-full">
              <button
                type="button"
                disabled={saving}
                onClick={handleQuickCheckIn}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Clock size={15} />
                {myTodayRecord ? 'Log check-out' : 'Check in now'}
              </button>
            </div>
          )
        )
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

      {/* TAB 1: DAILY ATTENDANCE LOGS */}
      {(!isAdminOrHr || activeTab === 'logs') && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5 mb-5">
            {[
              ['Total Logs', stats.total, 'text-slate-900'],
              ['Present', stats.present, 'text-emerald-700'],
              ['Late', stats.late, 'text-amber-700'],
              ['Absent', stats.absent, 'text-rose-700'],
              ['On Leave', stats.leave, 'text-indigo-700'],
            ].map(([label, val, tone]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">{label}</p>
                <p className={`mt-1.5 text-2xl font-bold tabular-nums ${tone}`}>{val}</p>
              </div>
            ))}
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            {isAdminOrHr && (
              <div className="relative min-w-[210px] max-w-xs flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by employee, code, branch..."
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

            {isAdminOrHr && (
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                <option value="all">All sources</option>
                <option value="Biometric">Biometric Device</option>
                <option value="Manual">Manual Entry</option>
                <option value="Self Check-In">Self Check-In</option>
              </select>
            )}

            {(dateFilter || statusFilter !== 'all' || sourceFilter !== 'all' || search) && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter('')
                  setStatusFilter('all')
                  setSourceFilter('all')
                  setSearch('')
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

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
                      <th className="px-4 py-3">Date &amp; Shift</th>
                      <th className="px-4 py-3">Check In</th>
                      <th className="px-4 py-3">Check Out</th>
                      <th className="px-4 py-3">Worked / Late</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Status</th>
                      {isAdminOrHr && <th className="px-4 py-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRecords.map((rec) => {
                      const emp = employeeMap.get(rec.employee_id)
                      const name = rec.employee_name || emp?.name || `Employee #${rec.employee_id}`
                      const code = rec.employee_code || emp?.employee_id
                      const branch = rec.branch_area || emp?.branch_area
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{name}</p>
                            <p className="text-xs text-slate-500">
                              {code ? <span className="font-mono">{code}</span> : null}
                              {branch ? ` · ${branch}` : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="tabular-nums text-slate-800">{rec.attendance_date}</p>
                            <p className="text-xs text-slate-500">{rec.shift_name || 'Standard'}</p>
                          </td>
                          <td className="px-4 py-3 tabular-nums text-slate-600">{rec.check_in || '—'}</td>
                          <td className="px-4 py-3 tabular-nums text-slate-600">{rec.check_out || '—'}</td>
                          <td className="px-4 py-3 tabular-nums text-xs">
                            <p className="font-medium text-slate-800">
                              {formatDurationMinutes(rec.worked_minutes)}
                            </p>
                            {(rec.late_minutes > 0 || rec.overtime_minutes > 0) && (
                              <p className="text-slate-500">
                                {rec.late_minutes > 0 ? `Late ${rec.late_minutes}m` : ''}
                                {rec.late_minutes > 0 && rec.overtime_minutes > 0 ? ' · ' : ''}
                                {rec.overtime_minutes > 0 ? `OT ${rec.overtime_minutes}m` : ''}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                              {rec.source || 'Manual'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={rec.status} />
                          </td>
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
        </>
      )}

      {/* TAB 2: SHIFTS & TIMETABLES */}
      {isAdminOrHr && activeTab === 'shifts' && (
        <div className="space-y-6">
          {/* Timetables Section */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-teal-50 p-2 text-teal-700">
                  <CalendarClock size={18} />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Timetables</h2>
                  <p className="text-xs text-slate-600">
                    Define work hours, grace periods, breaks, and overtime thresholds (ZKBioTime style)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={openCreateTimetable}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-teal-800"
              >
                <Plus size={15} />
                Add timetable
              </button>
            </div>

            {timetables.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">
                No timetables created yet. Add your first timetable (e.g., 09:00–18:00) before creating a shift.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Timetable Name</th>
                      <th className="px-4 py-3">Timing</th>
                      <th className="px-4 py-3">Grace Late</th>
                      <th className="px-4 py-3">Break</th>
                      <th className="px-4 py-3">Target Hrs</th>
                      <th className="px-4 py-3">OT After</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {timetables.map((tt) => (
                      <tr key={tt.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                          {tt.code}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {tt.name}
                          {tt.is_overnight && (
                            <span className="ml-2 rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
                              Overnight
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-700">
                          {tt.check_in_time?.slice(0, 5)} – {tt.check_out_time?.slice(0, 5)}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">{tt.grace_late_minutes} min</td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">{tt.break_minutes} min</td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">{tt.work_hours_target}h</td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">{tt.overtime_after_minutes} min</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTimetable(tt)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                              title="Edit timetable"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTimetable(tt.id)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                              title="Delete timetable"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Shifts Section */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-sky-50 p-2 text-sky-700">
                  <Layers size={18} />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Shifts &amp; Employee Schedules</h2>
                  <p className="text-xs text-slate-600">
                    Combine timetables with working weekdays and assign shifts to employees
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={timetables.length === 0}
                onClick={openCreateShift}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Plus size={15} />
                Add shift
              </button>
            </div>

            {shifts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">
                No shifts configured yet. Create a timetable above, then add your company shifts.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Shift Name</th>
                      <th className="px-4 py-3">Timetable</th>
                      <th className="px-4 py-3">Work Days</th>
                      <th className="px-4 py-3">Assigned Staff</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shifts.map((sh) => (
                      <tr key={sh.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                          {sh.shift_code}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {sh.shift_name}
                          {sh.is_default && (
                            <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
                              Default
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <span className="font-medium">{sh.timetable_name}</span>{' '}
                          <span className="text-slate-500 tabular-nums">
                            ({sh.check_in_time?.slice(0, 5)}–{sh.check_out_time?.slice(0, 5)})
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{sh.work_days}</td>
                        <td className="px-4 py-3 tabular-nums font-semibold text-slate-800">
                          {sh.employee_count}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAssignModal(sh)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Users size={13} />
                              Assign staff
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditShift(sh)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                              title="Edit shift"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteShift(sh.id)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                              title="Delete shift"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: ATTENDANCE REPORTS & EXPORT */}
      {isAdminOrHr && activeTab === 'reports' && (
        <div className="space-y-5">
          {/* Report Filter & Export Toolbar */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">From Date</label>
                <input
                  type="date"
                  value={reportFilters.start_date}
                  onChange={(e) => setReportFilters({ ...reportFilters, start_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">To Date</label>
                <input
                  type="date"
                  value={reportFilters.end_date}
                  onChange={(e) => setReportFilters({ ...reportFilters, end_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Department</label>
                <select
                  value={reportFilters.department_id}
                  onChange={(e) => setReportFilters({ ...reportFilters, department_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-teal-600"
                >
                  <option value="">All departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.department_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Branch / Area</label>
                <select
                  value={reportFilters.branch_area}
                  onChange={(e) => setReportFilters({ ...reportFilters, branch_area: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-teal-600"
                >
                  <option value="">All branches</option>
                  {branchOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Shift</label>
                <select
                  value={reportFilters.shift_id}
                  onChange={(e) => setReportFilters({ ...reportFilters, shift_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-teal-600"
                >
                  <option value="">All shifts</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shift_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
                <select
                  value={reportFilters.status}
                  onChange={(e) => setReportFilters({ ...reportFilters, status: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-teal-600"
                >
                  <option value="all">All statuses</option>
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => loadDetailedReport()}
                disabled={reportLoading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <BarChart3 size={15} />
                {reportLoading ? 'Generating...' : 'Generate report'}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportReport('xlsx')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <FileSpreadsheet size={15} className="text-emerald-700" />
                  Export Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => handleExportReport('csv')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download size={15} />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer size={15} />
                  Print / PDF
                </button>
              </div>
            </div>
          </div>

          <div className="print-area space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
              {[
                ['Employees Covered', reportTotals.employees, 'text-slate-900'],
                ['Matching Logs', reportTotals.records, 'text-slate-900'],
                ['Total Worked Hours', `${reportTotals.workedHours}h`, 'text-teal-700'],
                ['Total Late Minutes', `${reportTotals.lateMinutes}m`, 'text-amber-700'],
                ['Overtime Hours', `${reportTotals.otHours}h`, 'text-sky-700'],
              ].map(([label, val, tone]) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-medium text-slate-500">{label}</p>
                  <p className={`mt-1.5 text-2xl font-bold tabular-nums ${tone}`}>{val}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Employee Attendance Summary ({reportFilters.start_date || 'Start'} to {reportFilters.end_date || 'Today'})
                </h2>
              </div>
              {reportLoading ? (
                <p className="p-8 text-sm text-slate-500">Calculating report metrics...</p>
              ) : !reportData || reportData.summary_rows.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No attendance records found for the selected report filters.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Employee</th>
                        <th className="px-4 py-3">Dept / Branch</th>
                        <th className="px-4 py-3">Shift</th>
                        <th className="px-4 py-3 text-right">Days</th>
                        <th className="px-4 py-3 text-right">Present</th>
                        <th className="px-4 py-3 text-right">Late</th>
                        <th className="px-4 py-3 text-right">Half</th>
                        <th className="px-4 py-3 text-right">Absent</th>
                        <th className="px-4 py-3 text-right">Leave</th>
                        <th className="px-4 py-3 text-right">Worked Hrs</th>
                        <th className="px-4 py-3 text-right">Late Min</th>
                        <th className="px-4 py-3 text-right">OT Hrs</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {reportData.summary_rows.map((row) => (
                        <tr key={row.employee_id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{row.employee_name}</p>
                            <p className="font-mono text-xs text-slate-500">{row.employee_code}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            <p>{row.department_name || 'Unassigned'}</p>
                            <p className="text-slate-400">{row.branch_area || '—'}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">{row.shift_name || 'Standard'}</td>
                          <td className="px-4 py-3 text-right font-medium text-slate-800">{row.total_days}</td>
                          <td className="px-4 py-3 text-right text-emerald-700 font-semibold">{row.present_days}</td>
                          <td className="px-4 py-3 text-right text-amber-700">{row.late_days}</td>
                          <td className="px-4 py-3 text-right text-orange-700">{row.half_days}</td>
                          <td className="px-4 py-3 text-right text-rose-700">{row.absent_days}</td>
                          <td className="px-4 py-3 text-right text-indigo-700">{row.leave_days}</td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900">{row.total_worked_hours}</td>
                          <td className="px-4 py-3 text-right text-slate-600">{row.total_late_minutes}</td>
                          <td className="px-4 py-3 text-right text-sky-700 font-medium">{row.total_overtime_hours}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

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
              onChange={(e) => {
                const emp = employeeMap.get(Number(e.target.value))
                setForm({
                  ...form,
                  employee_id: e.target.value,
                  shift_id: emp?.shift_id ? String(emp.shift_id) : form.shift_id,
                })
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              {employees.map((emp) => (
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

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Shift Rule (Optional)</label>
            <select
              value={form.shift_id}
              onChange={(e) => setForm({ ...form, shift_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="">Employee Default Shift</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shift_name} ({s.check_in_time?.slice(0, 5)}–{s.check_out_time?.slice(0, 5)})
                </option>
              ))}
            </select>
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

      {/* Create / Edit Timetable Modal */}
      <Modal
        open={Boolean(ttModal)}
        onClose={() => setTtModal(null)}
        title={ttModal === 'create' ? 'Add timetable' : 'Edit timetable'}
        subtitle="Configure expected punch windows, grace tolerance, and overtime rules"
      >
        <form onSubmit={handleSaveTimetable} className="space-y-4">
          {ttError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {ttError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Timetable Code *</label>
              <input
                type="text"
                required
                value={ttForm.code}
                onChange={(e) => setTtForm({ ...ttForm, code: e.target.value })}
                placeholder="e.g. TT-DAY"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Timetable Name *</label>
              <input
                type="text"
                required
                value={ttForm.name}
                onChange={(e) => setTtForm({ ...ttForm, name: e.target.value })}
                placeholder="e.g. Morning 09-18"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Check-In Time *</label>
              <input
                type="time"
                required
                value={ttForm.check_in_time}
                onChange={(e) => setTtForm({ ...ttForm, check_in_time: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Check-Out Time *</label>
              <input
                type="time"
                required
                value={ttForm.check_out_time}
                onChange={(e) => setTtForm({ ...ttForm, check_out_time: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Grace Late (min)</label>
              <input
                type="number"
                min="0"
                value={ttForm.grace_late_minutes}
                onChange={(e) => setTtForm({ ...ttForm, grace_late_minutes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Break Duration (min)</label>
              <input
                type="number"
                min="0"
                value={ttForm.break_minutes}
                onChange={(e) => setTtForm({ ...ttForm, break_minutes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Target Work Hours</label>
              <input
                type="number"
                min="1"
                max="24"
                step="0.5"
                value={ttForm.work_hours_target}
                onChange={(e) => setTtForm({ ...ttForm, work_hours_target: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Overtime Starts After (min)</label>
              <input
                type="number"
                min="0"
                value={ttForm.overtime_after_minutes}
                onChange={(e) => setTtForm({ ...ttForm, overtime_after_minutes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={ttForm.is_overnight}
              onChange={(e) => setTtForm({ ...ttForm, is_overnight: e.target.checked })}
              className="rounded border-slate-300 text-teal-700"
            />
            <span>Overnight shift (check-out falls on the next day)</span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setTtModal(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save timetable'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Shift Modal */}
      <Modal
        open={Boolean(shiftModal)}
        onClose={() => setShiftModal(null)}
        title={shiftModal === 'create' ? 'Add shift' : 'Edit shift'}
        subtitle="Link a timetable to working days of the week"
      >
        <form onSubmit={handleSaveShift} className="space-y-4">
          {shiftError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {shiftError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Shift Code *</label>
              <input
                type="text"
                required
                value={shiftForm.shift_code}
                onChange={(e) => setShiftForm({ ...shiftForm, shift_code: e.target.value })}
                placeholder="e.g. SH-GEN"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Shift Name *</label>
              <input
                type="text"
                required
                value={shiftForm.shift_name}
                onChange={(e) => setShiftForm({ ...shiftForm, shift_name: e.target.value })}
                placeholder="e.g. General Office Shift"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Linked Timetable *</label>
            <select
              required
              value={shiftForm.timetable_id}
              onChange={(e) => setShiftForm({ ...shiftForm, timetable_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="">Select timetable</option>
              {timetables.map((tt) => (
                <option key={tt.id} value={tt.id}>
                  {tt.name} ({tt.check_in_time?.slice(0, 5)}–{tt.check_out_time?.slice(0, 5)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Working Days</label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day) => {
                const selected = shiftForm.work_days.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleWorkDay(day)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      selected
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {day}
                  </button>
                )
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={shiftForm.is_default}
              onChange={(e) => setShiftForm({ ...shiftForm, is_default: e.target.checked })}
              className="rounded border-slate-300 text-teal-700"
            />
            <span>Set as default company shift (fallback for unassigned staff)</span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShiftModal(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save shift'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Assign Shift to Employees Modal */}
      <Modal
        open={Boolean(assignShiftTarget)}
        onClose={() => setAssignShiftTarget(null)}
        title={`Assign staff to ${assignShiftTarget?.shift_name || 'shift'}`}
        subtitle="Select employees who follow this shift schedule"
      >
        <form onSubmit={handleAssignShift} className="space-y-4">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={assignSearch}
              onChange={(e) => setAssignSearch(e.target.value)}
              placeholder="Search employee name, ID, or branch..."
              className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
            {employees
              .filter((emp) => {
                const q = assignSearch.trim().toLowerCase()
                if (!q) return true
                return (
                  (emp.name || '').toLowerCase().includes(q) ||
                  (emp.employee_id || '').toLowerCase().includes(q) ||
                  (emp.branch_area || '').toLowerCase().includes(q)
                )
              })
              .map((emp) => {
                const checked = assignSelectedIds.includes(emp.id)
                return (
                  <label
                    key={emp.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setAssignSelectedIds((prev) => [...prev, emp.id])
                          } else {
                            setAssignSelectedIds((prev) => prev.filter((id) => id !== emp.id))
                          }
                        }}
                        className="rounded border-slate-300 text-teal-700"
                      />
                      <div>
                        <p className="font-medium text-slate-900">{emp.name}</p>
                        <p className="text-xs text-slate-500">
                          <span className="font-mono">{emp.employee_id}</span>
                          {emp.branch_area ? ` · ${emp.branch_area}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-500">{emp.shift_name || 'Unassigned'}</span>
                  </label>
                )
              })}
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-600">{assignSelectedIds.length} selected</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAssignShiftTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || assignSelectedIds.length === 0}
                className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {saving ? 'Assigning...' : 'Assign shift'}
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </AppShell>
  )
}

export default Attendance
