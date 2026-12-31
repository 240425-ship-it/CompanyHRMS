import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
  ShieldAlert,
  Lock,
  RefreshCw,
  PenLine,
  CalendarHeart,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import MonthlyTimesheetView from '../components/MonthlyTimesheetView'
import StatusBadge from '../components/StatusBadge'
import api, { downloadAuthorizedFile } from '../services/api'
import { getCurrentSessionUser } from '../utils/auth'

const STATUS_OPTIONS = ['Present', 'Late', 'Half-Day', 'Absent', 'Leave', 'Missed Punch', 'Holiday', 'Weekend']
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const RULE_SCOPES = ['Employee', 'Branch', 'Department', 'Default']
const PENALTY_TYPES = ['None', 'Quarter-Day', 'Half-Day', 'Fixed Amount']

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
  timetable_type: 'Normal',
  check_in_time: '09:00',
  check_out_time: '18:00',
  rollover_cutoff_time: '04:00',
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

const EMPTY_RULE = {
  rule_name: '',
  scope_type: 'Default',
  employee_id: '',
  branch_id: '',
  department_id: '',
  shift_id: '',
  shift_start_time: '09:00',
  shift_end_time: '18:00',
  rollover_cutoff_time: '04:00',
  grace_late_minutes: '15',
  grace_early_out_minutes: '15',
  full_day_min_hours: '7.5',
  half_day_min_hours: '4.0',
  auto_break_minutes: '60',
  auto_break_after_hours: '5.0',
  overtime_threshold_minutes: '30',
  late_penalty_enabled: false,
  late_penalty_grace_count: '3',
  late_penalty_type: 'None',
  late_penalty_value: '0',
  flag_missing_punch: true,
  weekend_days: ['Sat', 'Sun'],
  is_active: true,
  notes: '',
}

function Attendance({ initialTab = 'logs' }) {
  const navigate = useNavigate()
  const session = getCurrentSessionUser()
  const isAdminOrHr = ['Admin', 'HR'].includes(session?.role)
  const myEmpId = session?.employeeId

  const [activeTab, setActiveTab] = useState(initialTab) // 'logs' | 'reports' | 'timetables' | 'shifts' | 'assign' | 'manual' | 'rules'
  const [records, setRecords] = useState([])
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [branches, setBranches] = useState([])
  const [timetables, setTimetables] = useState([])
  const [shifts, setShifts] = useState([])
  const [rules, setRules] = useState([])
  const [holidays, setHolidays] = useState([])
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
  const [ttModal, setTtModal] = useState(null)
  const [editingTt, setEditingTt] = useState(null)
  const [ttForm, setTtForm] = useState(EMPTY_TIMETABLE)
  const [ttError, setTtError] = useState('')

  // Shift modal
  const [shiftModal, setShiftModal] = useState(null)
  const [editingShift, setEditingShift] = useState(null)
  const [shiftForm, setShiftForm] = useState(EMPTY_SHIFT)
  const [shiftError, setShiftError] = useState('')

  // Assign Schedule state (dedicated tab + modal)
  const [assignShiftId, setAssignShiftId] = useState('')
  const [assignSelectedIds, setAssignSelectedIds] = useState([])
  const [assignSearch, setAssignSearch] = useState('')
  const [assignDeptFilter, setAssignDeptFilter] = useState('all')
  const [assignBranchFilter, setAssignBranchFilter] = useState('all')

  // Manual Punch state (dedicated tab)
  const [manualForm, setManualForm] = useState({
    employee_id: '',
    attendance_date: todayIso(),
    check_in: '09:00',
    check_out: '18:00',
    shift_id: '',
    remarks: '',
  })
  const [manualError, setManualError] = useState('')

  // Rules & Holidays state
  const [ruleModal, setRuleModal] = useState(null) // 'create' | 'edit' | null
  const [editingRule, setEditingRule] = useState(null)
  const [ruleForm, setRuleForm] = useState(EMPTY_RULE)
  const [ruleError, setRuleError] = useState('')
  const [holidayForm, setHolidayForm] = useState({
    holiday_date: todayIso(),
    holiday_name: '',
    branch_id: '',
    description: '',
  })
  const [lockRange, setLockRange] = useState({
    start_date: monthStartIso(),
    end_date: todayIso(),
    department_id: '',
    branch_area: '',
  })

  // Reports tab state
  const [reportView, setReportView] = useState('timesheet') // 'timesheet' | 'summary'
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
      const [attRes, empRes, deptRes, brRes, ttRes, shiftRes, ruleRes, holRes] = await Promise.all([
        api.get('/attendance/'),
        api.get('/employees/'),
        api.get('/departments/'),
        api.get('/branches/').catch(() => ({ data: [] })),
        api.get('/attendance/timetables'),
        api.get('/attendance/shifts'),
        api.get('/attendance/rules').catch(() => ({ data: [] })),
        api.get('/attendance/holidays').catch(() => ({ data: [] })),
      ])
      const empData = Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || []
      const shiftData = Array.isArray(shiftRes.data) ? shiftRes.data : []
      setRecords(Array.isArray(attRes.data) ? attRes.data : attRes.data.attendance || [])
      setEmployees(empData)
      setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.departments || [])
      setBranches(Array.isArray(brRes.data) ? brRes.data : [])
      setTimetables(Array.isArray(ttRes.data) ? ttRes.data : [])
      setShifts(shiftData)
      setRules(Array.isArray(ruleRes.data) ? ruleRes.data : [])
      setHolidays(Array.isArray(holRes.data) ? holRes.data : [])
      if (!assignShiftId && shiftData[0]?.id) setAssignShiftId(String(shiftData[0].id))
      if (!manualForm.employee_id && empData[0]?.id) {
        setManualForm((prev) => ({ ...prev, employee_id: String(empData[0].id) }))
      }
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
          const [attRes, empRes, deptRes, brRes, ttRes, shiftRes, ruleRes, holRes] = await Promise.all([
            api.get('/attendance/'),
            api.get('/employees/'),
            api.get('/departments/'),
            api.get('/branches/').catch(() => ({ data: [] })),
            api.get('/attendance/timetables'),
            api.get('/attendance/shifts'),
            api.get('/attendance/rules').catch(() => ({ data: [] })),
            api.get('/attendance/holidays').catch(() => ({ data: [] })),
          ])
          if (!active) return
          const empData = Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || []
          const shiftData = Array.isArray(shiftRes.data) ? shiftRes.data : []
          setRecords(Array.isArray(attRes.data) ? attRes.data : attRes.data.attendance || [])
          setEmployees(empData)
          setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.departments || [])
          setBranches(Array.isArray(brRes.data) ? brRes.data : [])
          setTimetables(Array.isArray(ttRes.data) ? ttRes.data : [])
          setShifts(shiftData)
          setRules(Array.isArray(ruleRes.data) ? ruleRes.data : [])
          setHolidays(Array.isArray(holRes.data) ? holRes.data : [])
          if (shiftData[0]?.id) setAssignShiftId(String(shiftData[0].id))
          if (empData[0]?.id) setManualForm((prev) => ({ ...prev, employee_id: String(empData[0].id) }))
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
    for (const b of branches) {
      if (b.branch_name) set.add(b.branch_name.trim())
    }
    for (const emp of employees) {
      if (emp.branch_name && emp.branch_name.trim()) set.add(emp.branch_name.trim())
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [branches, employees])

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      if (dateFilter && r.attendance_date !== dateFilter) return false
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (sourceFilter === 'Manual Punch' && !r.is_manual_punch && r.source !== 'Manual Punch') return false
      if (sourceFilter !== 'all' && sourceFilter !== 'Manual Punch' && (r.source || 'Manual') !== sourceFilter) return false
      if (q) {
        const emp = employeeMap.get(r.employee_id)
        const name = (r.employee_name || emp?.name || '').toLowerCase()
        const code = (r.employee_code || emp?.employee_id || '').toLowerCase()
        const branch = (r.branch_area || emp?.branch_name || emp?.branch_area || '').toLowerCase()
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

  const manualPunchRecords = useMemo(
    () => records.filter((r) => r.is_manual_punch || r.source === 'Manual Punch'),
    [records]
  )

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
      source: 'Manual Punch',
      is_manual_punch: true,
      remarks: form.remarks || null,
    }

    try {
      if (modalMode === 'create') {
        await api.post('/attendance/', payload)
        setFeedback('Attendance recorded (tagged as Manual Punch).')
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

  // Timetable Actions (Flexible & Normal)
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
      timetable_type: tt.timetable_type || 'Normal',
      check_in_time: (tt.check_in_time || '09:00:00').slice(0, 5),
      check_out_time: (tt.check_out_time || '18:00:00').slice(0, 5),
      rollover_cutoff_time: (tt.rollover_cutoff_time || '04:00:00').slice(0, 5),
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
    const toHms = (t) => (t && t.length === 5 ? `${t}:00` : t)
    const payload = {
      code: ttForm.code.trim(),
      name: ttForm.name.trim(),
      timetable_type: ttForm.timetable_type,
      check_in_time: toHms(ttForm.check_in_time),
      check_out_time: toHms(ttForm.check_out_time),
      rollover_cutoff_time: toHms(ttForm.rollover_cutoff_time || '04:00'),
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
        setFeedback(`Timetable "${payload.name}" (${payload.timetable_type}) created.`)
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
      const next = exists ? prev.work_days.filter((d) => d !== day) : [...prev.work_days, day]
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

  // Assign Schedule Actions
  const filteredAssignEmployees = useMemo(() => {
    const q = assignSearch.trim().toLowerCase()
    return employees.filter((emp) => {
      if (assignDeptFilter !== 'all' && String(emp.department_id) !== String(assignDeptFilter)) return false
      if (assignBranchFilter !== 'all' && (emp.branch_name || emp.branch_area || '') !== assignBranchFilter) {
        return false
      }
      if (q) {
        const matchName = (emp.name || '').toLowerCase().includes(q)
        const matchCode = (emp.employee_id || '').toLowerCase().includes(q)
        if (!matchName && !matchCode) return false
      }
      return true
    })
  }, [employees, assignSearch, assignDeptFilter, assignBranchFilter])

  const handleAssignSchedule = async (e) => {
    e.preventDefault()
    setError('')
    if (!assignShiftId || assignSelectedIds.length === 0) {
      setError('Select a shift and at least one employee.')
      return
    }
    setSaving(true)
    try {
      const res = await api.post(`/attendance/shifts/${assignShiftId}/assign`, {
        employee_ids: assignSelectedIds,
      })
      setFeedback(res.data.message || 'Schedule assigned to selected employees.')
      await refreshAttendance()
      setAssignSelectedIds([])
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to assign schedule.')
    } finally {
      setSaving(false)
    }
  }

  // Manual Punch Actions
  const handleManualPunchSubmit = async (e) => {
    e.preventDefault()
    setManualError('')
    if (!manualForm.employee_id || !manualForm.attendance_date) {
      setManualError('Employee and date are required.')
      return
    }
    if (!manualForm.check_in && !manualForm.check_out) {
      setManualError('Enter at least Check-In or Check-Out time.')
      return
    }
    const toHms = (t) => (t && t.length === 5 ? `${t}:00` : t || null)
    setSaving(true)
    try {
      const res = await api.post('/attendance/manual-punch', {
        employee_id: Number(manualForm.employee_id),
        attendance_date: manualForm.attendance_date,
        check_in: toHms(manualForm.check_in),
        check_out: toHms(manualForm.check_out),
        shift_id: manualForm.shift_id ? Number(manualForm.shift_id) : null,
        remarks: manualForm.remarks.trim() || null,
      })
      setFeedback(
        `Manual punch saved for ${res.data.employee_name} (${res.data.status}). Tagged as Manual Punch in all reports.`
      )
      setManualForm((prev) => ({ ...prev, remarks: '' }))
      await refreshAttendance()
    } catch (err) {
      setManualError(err.response?.data?.detail || 'Unable to save manual punch.')
    } finally {
      setSaving(false)
    }
  }

  // Attendance Rules & Holidays Actions
  const openCreateRule = () => {
    setEditingRule(null)
    setRuleForm({
      ...EMPTY_RULE,
      employee_id: employees[0]?.id ? String(employees[0].id) : '',
      branch_id: branches[0]?.id ? String(branches[0].id) : '',
      department_id: departments[0]?.id ? String(departments[0].id) : '',
    })
    setRuleError('')
    setRuleModal('create')
  }

  const openEditRule = (rule) => {
    setEditingRule(rule)
    setRuleForm({
      rule_name: rule.rule_name,
      scope_type: rule.scope_type,
      employee_id: rule.employee_id ? String(rule.employee_id) : '',
      branch_id: rule.branch_id ? String(rule.branch_id) : '',
      department_id: rule.department_id ? String(rule.department_id) : '',
      shift_id: rule.shift_id ? String(rule.shift_id) : '',
      shift_start_time: (rule.shift_start_time || '09:00:00').slice(0, 5),
      shift_end_time: (rule.shift_end_time || '18:00:00').slice(0, 5),
      rollover_cutoff_time: (rule.rollover_cutoff_time || '04:00:00').slice(0, 5),
      grace_late_minutes: String(rule.grace_late_minutes ?? 15),
      grace_early_out_minutes: String(rule.grace_early_out_minutes ?? 15),
      full_day_min_hours: String(rule.full_day_min_hours ?? 7.5),
      half_day_min_hours: String(rule.half_day_min_hours ?? 4.0),
      auto_break_minutes: String(rule.auto_break_minutes ?? 60),
      auto_break_after_hours: String(rule.auto_break_after_hours ?? 5.0),
      overtime_threshold_minutes: String(rule.overtime_threshold_minutes ?? 30),
      late_penalty_enabled: Boolean(rule.late_penalty_enabled),
      late_penalty_grace_count: String(rule.late_penalty_grace_count ?? 3),
      late_penalty_type: rule.late_penalty_type || 'None',
      late_penalty_value: String(rule.late_penalty_value ?? 0),
      flag_missing_punch: Boolean(rule.flag_missing_punch),
      weekend_days: (rule.weekend_days || 'Sat,Sun').split(',').map((d) => d.trim()).filter(Boolean),
      is_active: Boolean(rule.is_active),
      notes: rule.notes || '',
    })
    setRuleError('')
    setRuleModal('edit')
  }

  const toggleRuleWeekendDay = (day) => {
    setRuleForm((prev) => {
      const exists = prev.weekend_days.includes(day)
      const next = exists ? prev.weekend_days.filter((d) => d !== day) : [...prev.weekend_days, day]
      return { ...prev, weekend_days: next }
    })
  }

  const handleSaveRule = async (e) => {
    e.preventDefault()
    setRuleError('')
    setSaving(true)
    const toHms = (t) => (t && t.length === 5 ? `${t}:00` : t)
    const payload = {
      rule_name: ruleForm.rule_name.trim(),
      scope_type: ruleForm.scope_type,
      employee_id: ruleForm.scope_type === 'Employee' && ruleForm.employee_id ? Number(ruleForm.employee_id) : null,
      branch_id: ruleForm.scope_type === 'Branch' && ruleForm.branch_id ? Number(ruleForm.branch_id) : null,
      department_id: ruleForm.scope_type === 'Department' && ruleForm.department_id ? Number(ruleForm.department_id) : null,
      shift_id: ruleForm.shift_id ? Number(ruleForm.shift_id) : null,
      shift_start_time: toHms(ruleForm.shift_start_time),
      shift_end_time: toHms(ruleForm.shift_end_time),
      rollover_cutoff_time: toHms(ruleForm.rollover_cutoff_time),
      grace_late_minutes: Number(ruleForm.grace_late_minutes || 0),
      grace_early_out_minutes: Number(ruleForm.grace_early_out_minutes || 0),
      full_day_min_hours: Number(ruleForm.full_day_min_hours || 7.5),
      half_day_min_hours: Number(ruleForm.half_day_min_hours || 4.0),
      auto_break_minutes: Number(ruleForm.auto_break_minutes || 0),
      auto_break_after_hours: Number(ruleForm.auto_break_after_hours || 5.0),
      overtime_threshold_minutes: Number(ruleForm.overtime_threshold_minutes || 0),
      late_penalty_enabled: Boolean(ruleForm.late_penalty_enabled),
      late_penalty_grace_count: Number(ruleForm.late_penalty_grace_count || 0),
      late_penalty_type: ruleForm.late_penalty_type,
      late_penalty_value: Number(ruleForm.late_penalty_value || 0),
      flag_missing_punch: Boolean(ruleForm.flag_missing_punch),
      weekend_days: ruleForm.weekend_days.join(',') || 'Sat,Sun',
      is_active: Boolean(ruleForm.is_active),
      notes: ruleForm.notes.trim() || null,
    }
    try {
      if (ruleModal === 'create') {
        await api.post('/attendance/rules', payload)
        setFeedback(`Created ${payload.scope_type}-level rule "${payload.rule_name}".`)
      } else if (ruleModal === 'edit' && editingRule) {
        await api.put(`/attendance/rules/${editingRule.id}`, payload)
        setFeedback(`Updated rule "${payload.rule_name}". Locked payroll snapshots remain unchanged.`)
      }
      await refreshAttendance()
      setRuleModal(null)
    } catch (err) {
      setRuleError(err.response?.data?.detail || 'Unable to save attendance rule.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteRule = async (id) => {
    try {
      await api.delete(`/attendance/rules/${id}`)
      setFeedback('Attendance rule deleted.')
      await refreshAttendance()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete rule.')
    }
  }

  const handleAddHoliday = async (e) => {
    e.preventDefault()
    if (!holidayForm.holiday_name.trim() || !holidayForm.holiday_date) return
    setSaving(true)
    try {
      await api.post('/attendance/holidays', {
        holiday_date: holidayForm.holiday_date,
        holiday_name: holidayForm.holiday_name.trim(),
        branch_id: holidayForm.branch_id ? Number(holidayForm.branch_id) : null,
        description: holidayForm.description.trim() || null,
      })
      setHolidayForm({ holiday_date: todayIso(), holiday_name: '', branch_id: '', description: '' })
      setFeedback('Holiday added to attendance calendar.')
      await refreshAttendance()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to add holiday.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteHoliday = async (id) => {
    try {
      await api.delete(`/attendance/holidays/${id}`)
      setFeedback('Holiday removed.')
      await refreshAttendance()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete holiday.')
    }
  }

  const handleLockOrRecalculate = async (endpoint) => {
    setSaving(true)
    setError('')
    try {
      const res = await api.post(`/attendance/${endpoint}`, {
        start_date: lockRange.start_date,
        end_date: lockRange.end_date,
        department_id: lockRange.department_id ? Number(lockRange.department_id) : null,
        branch_area: lockRange.branch_area || null,
      })
      setFeedback(res.data.message)
      await refreshAttendance()
    } catch (err) {
      setError(err.response?.data?.detail || `Unable to ${endpoint} attendance records.`)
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
      manualPunches: rows.reduce((acc, r) => acc + Number(r.manual_punch_days || 0), 0),
    }
  }, [reportData])

  const pageMetaByTab = {
    logs: ['Attendance Logs', 'Daily check-ins, biometric sync results, manual punch flags, and locked snapshots'],
    reports: ['Attendance Reports & Export', 'Export summary and daily attendance logs to Excel, CSV, or PDF'],
    timetables: ['Timetables (Flexible & Normal)', 'Configure check-in/out times, rollover cutoffs, breaks, and grace tolerances'],
    shifts: ['Shifts', 'Manage shift codes, linked timetables, and weekly working days'],
    assign: ['Assign Schedule', 'Assign shifts and timetables to staff by employee, department, or branch'],
    manual: ['Manual Punch', 'Enter manual attendance punches clearly flagged as Manual Punch in all reports'],
    rules: ['Attendance Rules & Snapshots', 'Rule priority (Employee > Branch > Department > Default), holidays, and payroll locking'],
  }

  const [headerTitle, headerSubtitle] = isAdminOrHr
    ? pageMetaByTab[activeTab] || pageMetaByTab.logs
    : ['Attendance', 'Your attendance history and daily check-in']

  return (
    <AppShell
      title={headerTitle}
      subtitle={headerSubtitle}
      actions={
        isAdminOrHr ? (
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-1">
              {[
                { id: 'logs', label: 'Daily Logs', icon: Clock, route: '/attendance' },
                { id: 'reports', label: 'Reports & Export', icon: BarChart3 },
                { id: 'timetables', label: 'Timetables', icon: CalendarClock, route: '/attendance/timetables' },
                { id: 'shifts', label: 'Shift', icon: Layers, route: '/attendance/shifts' },
                { id: 'assign', label: 'Assign Schedule', icon: Users, route: '/attendance/assign-schedule' },
                { id: 'manual', label: 'Manual Punch', icon: PenLine, route: '/attendance/manual-punch' },
                { id: 'rules', label: 'Attendance Rules', icon: ShieldAlert, route: '/attendance/rules' },
              ].map((tab) => {
                const Icon = tab.icon
                const active = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      if (tab.route) {
                        navigate(tab.route)
                      } else {
                        setActiveTab(tab.id)
                        if (tab.id === 'reports' && reportData === null && !reportLoading) {
                          loadDetailedReport()
                        }
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon size={14} />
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

      {/* TAB: DAILY ATTENDANCE LOGS */}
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
                <option value="Manual Punch">Manual Punch</option>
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
                      <th className="px-4 py-3">Check In / Out</th>
                      <th className="px-4 py-3">Worked / Late / OT</th>
                      <th className="px-4 py-3">Source &amp; Flags</th>
                      <th className="px-4 py-3">Status</th>
                      {isAdminOrHr && <th className="px-4 py-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRecords.map((rec) => {
                      const emp = employeeMap.get(rec.employee_id)
                      const name = rec.employee_name || emp?.name || `Employee #${rec.employee_id}`
                      const code = rec.employee_code || emp?.employee_id
                      const branch = rec.branch_area || emp?.branch_name || emp?.branch_area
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
                          <td className="px-4 py-3 tabular-nums text-xs text-slate-700">
                            <p>In: {rec.check_in || '—'}</p>
                            <p>Out: {rec.check_out || '—'}</p>
                          </td>
                          <td className="px-4 py-3 tabular-nums text-xs">
                            <p className="font-medium text-slate-800">
                              {formatDurationMinutes(rec.worked_minutes)}
                            </p>
                            {(rec.late_minutes > 0 || rec.early_out_minutes > 0 || rec.overtime_minutes > 0) && (
                              <p className="text-slate-500">
                                {rec.late_minutes > 0 ? `Late ${rec.late_minutes}m ` : ''}
                                {rec.early_out_minutes > 0 ? `Early ${rec.early_out_minutes}m ` : ''}
                                {rec.overtime_minutes > 0 ? `OT ${rec.overtime_minutes}m` : ''}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1">
                              <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                                {rec.source || 'Manual'}
                              </span>
                              {(rec.is_manual_punch || rec.source === 'Manual Punch') && (
                                <StatusBadge status="Manual Punch" />
                              )}
                              {rec.is_locked && <StatusBadge status="Locked" />}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={rec.status} />
                          </td>
                          {isAdminOrHr && (
                            <td className="px-4 py-3 text-right">
                              {rec.is_locked ? (
                                <span className="inline-flex items-center gap-1 text-xs text-slate-400" title="Locked for payroll">
                                  <Lock size={14} /> Locked
                                </span>
                              ) : (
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
                              )}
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

      {/* TAB: TIMETABLES (FLEXIBLE & NORMAL) */}
      {isAdminOrHr && activeTab === 'timetables' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="rounded-lg bg-teal-50 p-2 text-teal-700">
                <CalendarClock size={18} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Timetables (Flexible &amp; Normal)</h2>
                <p className="text-xs text-slate-600">
                  Configure Normal fixed-timing or Flexible window timetables, rollover cutoffs, breaks, and grace minutes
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
              No timetables created yet. Add a Normal or Flexible timetable to link with shifts.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Timetable Name</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Timing &amp; Rollover</th>
                    <th className="px-4 py-3">Grace / Break</th>
                    <th className="px-4 py-3">Target / OT</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {timetables.map((tt) => (
                    <tr key={tt.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">{tt.code}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {tt.name}
                        {tt.is_overnight && (
                          <span className="ml-2 rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
                            Overnight
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${
                            tt.timetable_type === 'Flexible'
                              ? 'bg-sky-50 text-sky-800'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {tt.timetable_type || 'Normal'}
                        </span>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-xs text-slate-700">
                        <p>{tt.check_in_time?.slice(0, 5)} – {tt.check_out_time?.slice(0, 5)}</p>
                        <p className="text-slate-500">Cutoff: {(tt.rollover_cutoff_time || '04:00:00').slice(0, 5)}</p>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-xs text-slate-600">
                        Grace {tt.grace_late_minutes}m · Break {tt.break_minutes}m
                      </td>
                      <td className="px-4 py-3 tabular-nums text-xs text-slate-600">
                        {tt.work_hours_target}h target · OT &gt;{tt.overtime_after_minutes}m
                      </td>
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
      )}

      {/* TAB: SHIFTS */}
      {isAdminOrHr && activeTab === 'shifts' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="rounded-lg bg-sky-50 p-2 text-sky-700">
                <Layers size={18} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Shifts &amp; Working Days</h2>
                <p className="text-xs text-slate-600">
                  Combine Flexible or Normal timetables with working weekdays
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/attendance/assign-schedule')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Users size={15} />
                Assign schedules
              </button>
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
          </div>

          {shifts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              No shifts configured yet. Create a Timetable first, then add your shifts here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Shift Name</th>
                    <th className="px-4 py-3">Linked Timetable</th>
                    <th className="px-4 py-3">Work Days</th>
                    <th className="px-4 py-3">Assigned Staff</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shifts.map((sh) => (
                    <tr key={sh.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">{sh.shift_code}</td>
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
                        <span className="text-slate-500">({sh.timetable_type || 'Normal'})</span>{' '}
                        <span className="text-slate-500 tabular-nums">
                          {sh.check_in_time?.slice(0, 5)}–{sh.check_out_time?.slice(0, 5)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{sh.work_days}</td>
                      <td className="px-4 py-3 tabular-nums font-semibold text-slate-800">{sh.employee_count}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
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
      )}

      {/* TAB: ASSIGN SCHEDULE */}
      {isAdminOrHr && activeTab === 'assign' && (
        <form onSubmit={handleAssignSchedule} className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Target Shift Schedule *</label>
                <select
                  required
                  value={assignShiftId}
                  onChange={(e) => setAssignShiftId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
                >
                  <option value="">Select shift</option>
                  {shifts.map((sh) => (
                    <option key={sh.id} value={sh.id}>
                      {sh.shift_name} ({sh.check_in_time?.slice(0, 5)}–{sh.check_out_time?.slice(0, 5)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Filter by Department</label>
                <select
                  value={assignDeptFilter}
                  onChange={(e) => setAssignDeptFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
                >
                  <option value="all">All departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.department_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Filter by Branch / Area</label>
                <select
                  value={assignBranchFilter}
                  onChange={(e) => setAssignBranchFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
                >
                  <option value="all">All branches</option>
                  {branchOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Search Employee</label>
                <input
                  type="text"
                  value={assignSearch}
                  onChange={(e) => setAssignSearch(e.target.value)}
                  placeholder="Name or ID..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setAssignSelectedIds(filteredAssignEmployees.map((e) => e.id))}
                  className="font-semibold text-teal-700 hover:underline"
                >
                  Select all visible ({filteredAssignEmployees.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAssignSelectedIds([])}
                  className="font-medium text-slate-600 hover:underline"
                >
                  Clear selection
                </button>
                <span className="text-slate-500 tabular-nums">{assignSelectedIds.length} selected</span>
              </div>

              <button
                type="submit"
                disabled={saving || !assignShiftId || assignSelectedIds.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Users size={15} />
                {saving ? 'Assigning...' : 'Assign shift schedule'}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3 w-10">Pick</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Branch / Area</th>
                    <th className="px-4 py-3">Current Assigned Shift</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAssignEmployees.map((emp) => {
                    const checked = assignSelectedIds.includes(emp.id)
                    return (
                      <tr key={emp.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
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
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{emp.name}</p>
                          <p className="font-mono text-xs text-slate-500">{emp.employee_id}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">{emp.department_name || 'Unassigned'}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{emp.branch_name || emp.branch_area || '—'}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                            {emp.shift_name || 'Default Company Shift'}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </form>
      )}

      {/* TAB: MANUAL PUNCH (WITH REPORT INDICATOR) */}
      {isAdminOrHr && activeTab === 'manual' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleManualPunchSubmit}
            className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4 h-fit"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">Enter Manual Punch</h2>
              <p className="text-xs text-slate-600">
                Punches entered here evaluate active Attendance Rules and are clearly marked as{' '}
                <strong className="text-amber-800">Manual Punch</strong> in every report &amp; export.
              </p>
            </div>

            {manualError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {manualError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Employee *</label>
              <select
                required
                value={manualForm.employee_id}
                onChange={(e) => setManualForm({ ...manualForm, employee_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                <option value="">Select employee</option>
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
                  value={manualForm.attendance_date}
                  onChange={(e) => setManualForm({ ...manualForm, attendance_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Shift Rule</label>
                <select
                  value={manualForm.shift_id}
                  onChange={(e) => setManualForm({ ...manualForm, shift_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
                >
                  <option value="">Priority / Employee Default</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shift_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Check-In Time</label>
                <input
                  type="time"
                  step="1"
                  value={manualForm.check_in}
                  onChange={(e) => setManualForm({ ...manualForm, check_in: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Check-Out Time</label>
                <input
                  type="time"
                  step="1"
                  value={manualForm.check_out}
                  onChange={(e) => setManualForm({ ...manualForm, check_out: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Reason / Remarks</label>
              <input
                type="text"
                value={manualForm.remarks}
                onChange={(e) => setManualForm({ ...manualForm, remarks: e.target.value })}
                placeholder="e.g. Forgot biometric badge, site duty"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <PenLine size={15} />
              {saving ? 'Recording...' : 'Save manual punch'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Manual Punch History ({manualPunchRecords.length})
              </h2>
              <p className="text-xs text-slate-600">
                All manually adjusted punches tracked with explicit report audit flags
              </p>
            </div>
            {manualPunchRecords.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No manual punches logged yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">In / Out</th>
                      <th className="px-4 py-3">Status &amp; Flag</th>
                      <th className="px-4 py-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {manualPunchRecords.slice(0, 30).map((rec) => (
                      <tr key={rec.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{rec.employee_name || `#${rec.employee_id}`}</p>
                          <p className="font-mono text-xs text-slate-500">{rec.employee_code}</p>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-700">{rec.attendance_date}</td>
                        <td className="px-4 py-3 tabular-nums text-xs text-slate-600">
                          {rec.check_in || '—'} → {rec.check_out || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            <StatusBadge status={rec.status} />
                            <StatusBadge status="Manual Punch" />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{rec.remarks || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: ATTENDANCE RULES, HOLIDAYS & PAYROLL LOCK */}
      {isAdminOrHr && activeTab === 'rules' && (
        <div className="space-y-6">
          {/* Priority Banner */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-xs sm:text-sm text-teal-900 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">
                Rule Resolution Priority: Employee &gt; Branch / Area &gt; Department &gt; Default
              </p>
              <p className="text-xs text-teal-800 mt-0.5">
                Holidays, Approved Leaves, and Weekends are evaluated first. Daily calculations store an immutable rule snapshot once locked for closed payroll.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateRule}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Plus size={15} />
              Add attendance rule
            </button>
          </div>

          {/* Rules List */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Configured Attendance Rules</h2>
            </div>
            {rules.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">
                No custom rules configured yet (built-in standard defaults are active). Click &quot;Add attendance rule&quot; to customize grace, break, OT, late penalty, and cutoff settings.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Priority &amp; Scope</th>
                      <th className="px-4 py-3">Rule &amp; Target</th>
                      <th className="px-4 py-3">Shift &amp; Rollover</th>
                      <th className="px-4 py-3">Hours &amp; Auto-Break</th>
                      <th className="px-4 py-3">OT &amp; Penalty</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rules.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                            #{r.priority_rank} {r.scope_type}
                          </span>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {r.is_active ? 'Active' : 'Disabled'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{r.rule_name}</p>
                          <p className="text-xs text-slate-600">
                            {r.employee_name || r.branch_name || r.department_name || 'Company-wide Default'}
                          </p>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-xs text-slate-700">
                          <p>{r.shift_start_time?.slice(0, 5)}–{r.shift_end_time?.slice(0, 5)} (Cutoff {r.rollover_cutoff_time?.slice(0, 5)})</p>
                          <p className="text-slate-500">Grace In {r.grace_late_minutes}m · Early {r.grace_early_out_minutes}m</p>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-xs text-slate-700">
                          <p>Full ≥ {r.full_day_min_hours}h · Half ≥ {r.half_day_min_hours}h</p>
                          <p className="text-slate-500">Auto-break {r.auto_break_minutes}m after {r.auto_break_after_hours}h</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <p>OT &gt; {r.overtime_threshold_minutes}m · {r.flag_missing_punch ? 'Flags Missed Punch' : 'No Missing Flag'}</p>
                          <p className="text-slate-500">
                            {r.late_penalty_enabled
                              ? `Penalty: ${r.late_penalty_type} after ${r.late_penalty_grace_count} lates`
                              : 'No late penalty'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditRule(r)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                              title="Edit rule"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRule(r.id)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                              title="Delete rule"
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

          {/* Bottom Grid: Lock Payroll Snapshots + Holiday Calendar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Lock / Recalculate Period */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-slate-100 p-2 text-slate-800">
                  <Lock size={18} />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Lock Attendance &amp; Snapshot Protection</h3>
                  <p className="text-xs text-slate-600">
                    Lock daily results before running payroll so future rule edits never alter closed periods.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">From Date</label>
                  <input
                    type="date"
                    value={lockRange.start_date}
                    onChange={(e) => setLockRange({ ...lockRange, start_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">To Date</label>
                  <input
                    type="date"
                    value={lockRange.end_date}
                    onChange={(e) => setLockRange({ ...lockRange, end_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleLockOrRecalculate('lock')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Lock size={14} />
                  Lock period snapshots
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleLockOrRecalculate('recalculate')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                >
                  <RefreshCw size={14} />
                  Recalculate unlocked days
                </button>
                {session?.role === 'Admin' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleLockOrRecalculate('unlock')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Unlock
                  </button>
                )}
              </div>
            </div>

            {/* Holidays Calendar */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-purple-50 p-2 text-purple-700">
                  <CalendarHeart size={18} />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Company &amp; Branch Holidays</h3>
                  <p className="text-xs text-slate-600">
                    Checked first in Attendance Rule evaluation before Weekend &amp; Shift timing.
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddHoliday} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="date"
                  required
                  value={holidayForm.holiday_date}
                  onChange={(e) => setHolidayForm({ ...holidayForm, holiday_date: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  required
                  value={holidayForm.holiday_name}
                  onChange={(e) => setHolidayForm({ ...holidayForm, holiday_name: e.target.value })}
                  placeholder="Holiday name"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Add holiday
                </button>
              </form>

              {holidays.length === 0 ? (
                <p className="text-xs text-slate-500">No holidays added yet.</p>
              ) : (
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                  {holidays.map((h) => (
                    <div key={h.id} className="flex items-center justify-between py-2 text-xs">
                      <div>
                        <span className="font-semibold text-slate-800">{h.holiday_name}</span>{' '}
                        <span className="text-slate-500 tabular-nums">({h.holiday_date})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteHoliday(h.id)}
                        className="text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: ATTENDANCE REPORTS & EXPORT */}
      {isAdminOrHr && activeTab === 'reports' && (
        <div className="space-y-5">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setReportView('timesheet')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  reportView === 'timesheet' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly Timesheet (1–31 Days PDF)
              </button>
              <button
                type="button"
                onClick={() => {
                  setReportView('summary')
                  if (reportData === null && !reportLoading) loadDetailedReport()
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  reportView === 'summary' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All-Staff Summary Matrix
              </button>
            </div>
          </div>

          {reportView === 'timesheet' ? (
            <MonthlyTimesheetView employees={employees} canPickEmployee />
          ) : (
            <div className="space-y-5">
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
                ['Manual Punch Entries', reportTotals.manualPunches, 'text-amber-800'],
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
                        <th className="px-4 py-3 text-right">Missed</th>
                        <th className="px-4 py-3 text-right">Manual Punch</th>
                        <th className="px-4 py-3 text-right">Worked Hrs</th>
                        <th className="px-4 py-3 text-right">Late / Early</th>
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
                          <td className="px-4 py-3 text-right text-rose-700">{row.missed_punch_days}</td>
                          <td className="px-4 py-3 text-right">
                            {row.manual_punch_days > 0 ? (
                              <span className="inline-flex rounded bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                                {row.manual_punch_days} Manual
                              </span>
                            ) : (
                              '0'
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900">{row.total_worked_hours}</td>
                          <td className="px-4 py-3 text-right text-xs text-slate-600">
                            {row.total_late_minutes}m / {row.total_early_out_minutes}m
                          </td>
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

      {/* Create / Edit Timetable Modal (Flexible & Normal) */}
      <Modal
        open={Boolean(ttModal)}
        onClose={() => setTtModal(null)}
        title={ttModal === 'create' ? 'Add timetable' : 'Edit timetable'}
        subtitle="Configure Normal or Flexible timetable rules, rollover cutoff, and grace windows"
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Timetable Mode *</label>
              <select
                value={ttForm.timetable_type}
                onChange={(e) => setTtForm({ ...ttForm, timetable_type: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                <option value="Normal">Normal (Fixed Check-In &amp; Out)</option>
                <option value="Flexible">Flexible (Total Work Hours Target)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Rollover Cutoff Time</label>
              <input
                type="time"
                value={ttForm.rollover_cutoff_time}
                onChange={(e) => setTtForm({ ...ttForm, rollover_cutoff_time: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Check-In / Window Start *</label>
              <input
                type="time"
                required
                value={ttForm.check_in_time}
                onChange={(e) => setTtForm({ ...ttForm, check_in_time: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Check-Out / Window End *</label>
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
                  {tt.name} ({tt.timetable_type || 'Normal'} · {tt.check_in_time?.slice(0, 5)}–{tt.check_out_time?.slice(0, 5)})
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

      {/* Create / Edit Attendance Rule Modal */}
      <Modal
        open={Boolean(ruleModal)}
        onClose={() => setRuleModal(null)}
        title={ruleModal === 'create' ? 'Create attendance rule' : 'Edit attendance rule'}
        subtitle="Priority: Employee > Branch > Department > Default (Holidays, Leaves, and Weekends checked first)"
        size="lg"
      >
        <form onSubmit={handleSaveRule} className="space-y-4">
          {ruleError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {ruleError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Rule Name *</label>
              <input
                type="text"
                required
                value={ruleForm.rule_name}
                onChange={(e) => setRuleForm({ ...ruleForm, rule_name: e.target.value })}
                placeholder="e.g. Plant A Strict Rule"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Priority Scope *</label>
              <select
                value={ruleForm.scope_type}
                onChange={(e) => setRuleForm({ ...ruleForm, scope_type: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {RULE_SCOPES.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>

            {ruleForm.scope_type === 'Employee' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Target Employee *</label>
                <select
                  required
                  value={ruleForm.employee_id}
                  onChange={(e) => setRuleForm({ ...ruleForm, employee_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select employee</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employee_id} — {e.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {ruleForm.scope_type === 'Branch' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Target Branch *</label>
                <select
                  required
                  value={ruleForm.branch_id}
                  onChange={(e) => setRuleForm({ ...ruleForm, branch_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select branch</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.branch_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {ruleForm.scope_type === 'Department' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Target Department *</label>
                <select
                  required
                  value={ruleForm.department_id}
                  onChange={(e) => setRuleForm({ ...ruleForm, department_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.department_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Shift Start Time</label>
              <input
                type="time"
                value={ruleForm.shift_start_time}
                onChange={(e) => setRuleForm({ ...ruleForm, shift_start_time: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Shift End Time</label>
              <input
                type="time"
                value={ruleForm.shift_end_time}
                onChange={(e) => setRuleForm({ ...ruleForm, shift_end_time: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Rollover Cutoff Time</label>
              <input
                type="time"
                value={ruleForm.rollover_cutoff_time}
                onChange={(e) => setRuleForm({ ...ruleForm, rollover_cutoff_time: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Grace Late (min)</label>
              <input
                type="number"
                min="0"
                value={ruleForm.grace_late_minutes}
                onChange={(e) => setRuleForm({ ...ruleForm, grace_late_minutes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Grace Early-Out (min)</label>
              <input
                type="number"
                min="0"
                value={ruleForm.grace_early_out_minutes}
                onChange={(e) => setRuleForm({ ...ruleForm, grace_early_out_minutes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Full-Day Min Hours</label>
              <input
                type="number"
                min="1"
                max="24"
                step="0.5"
                value={ruleForm.full_day_min_hours}
                onChange={(e) => setRuleForm({ ...ruleForm, full_day_min_hours: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Half-Day Min Hours</label>
              <input
                type="number"
                min="0.5"
                max="12"
                step="0.5"
                value={ruleForm.half_day_min_hours}
                onChange={(e) => setRuleForm({ ...ruleForm, half_day_min_hours: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Auto-Break (min)</label>
              <input
                type="number"
                min="0"
                value={ruleForm.auto_break_minutes}
                onChange={(e) => setRuleForm({ ...ruleForm, auto_break_minutes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Auto-Break After (hrs)</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={ruleForm.auto_break_after_hours}
                onChange={(e) => setRuleForm({ ...ruleForm, auto_break_after_hours: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">OT Threshold (min)</label>
              <input
                type="number"
                min="0"
                value={ruleForm.overtime_threshold_minutes}
                onChange={(e) => setRuleForm({ ...ruleForm, overtime_threshold_minutes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Late Penalty Policy</label>
              <select
                value={ruleForm.late_penalty_type}
                onChange={(e) =>
                  setRuleForm({
                    ...ruleForm,
                    late_penalty_type: e.target.value,
                    late_penalty_enabled: e.target.value !== 'None',
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {PENALTY_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Late Grace Count / Month</label>
              <input
                type="number"
                min="0"
                value={ruleForm.late_penalty_grace_count}
                onChange={(e) => setRuleForm({ ...ruleForm, late_penalty_grace_count: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Weekend Days</label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day) => {
                const selected = ruleForm.weekend_days.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleRuleWeekendDay(day)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                      selected
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {day}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-slate-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={ruleForm.flag_missing_punch}
                onChange={(e) => setRuleForm({ ...ruleForm, flag_missing_punch: e.target.checked })}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Flag single/unpaired punches as &quot;Missed Punch&quot;</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={ruleForm.is_active}
                onChange={(e) => setRuleForm({ ...ruleForm, is_active: e.target.checked })}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Rule active</span>
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setRuleModal(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save rule'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  )
}

export default Attendance
