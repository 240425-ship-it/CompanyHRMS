import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Search,
  Plus,
  Download,
  Upload,
  FileSpreadsheet,
  Pencil,
  Trash2,
  Eye,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import api, { downloadAuthorizedFile } from '../services/api'

const EMPTY_FORM = {
  employee_id: '',
  name: '',
  phone_no: '',
  email_address: '',
  national_id: '',
  id_expiry_date: '',
  national_address: '',
  passport_number: '',
  local_address: '',
  home_address: '',
  branch_area: '',
  biometric_user_id: '',
  basic_salary: '0',
  allowances: '0',
  default_deductions: '0',
  department_id: '',
  reporting_manager_id: '',
  shift_id: '',
}

function formatCurrency(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN')}`
}

function Employees() {
  const [searchParams, setSearchParams] = useSearchParams()

  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [shifts, setShifts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const [search, setSearch] = useState(() => searchParams.get('q') || '')
  const [deptFilter, setDeptFilter] = useState('all')
  const [branchFilter, setBranchFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const [modalMode, setModalMode] = useState(null) // 'create' | 'edit' | 'view' | 'import' | null
  const [selectedEmp, setSelectedEmp] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)

  // Bulk Excel import state
  const [importFile, setImportFile] = useState(null)
  const [updateExisting, setUpdateExisting] = useState(false)
  const [createMissingDepts, setCreateMissingDepts] = useState(true)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const [importError, setImportError] = useState('')

  const refreshEmployees = async () => {
    const [empRes, deptRes, shiftRes] = await Promise.all([
      api.get('/employees/'),
      api.get('/departments/'),
      api.get('/attendance/shifts').catch(() => ({ data: [] })),
    ])
    setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
    setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.departments || [])
    setShifts(Array.isArray(shiftRes.data) ? shiftRes.data : [])
  }

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const [empRes, deptRes, shiftRes] = await Promise.all([
          api.get('/employees/'),
          api.get('/departments/'),
          api.get('/attendance/shifts').catch(() => ({ data: [] })),
        ])
        if (!active) return
        setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.departments || [])
        setShifts(Array.isArray(shiftRes.data) ? shiftRes.data : [])
      } catch {
        if (active) setError('Unable to load employees.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [])

  const branchOptions = useMemo(() => {
    const set = new Set()
    for (const emp of employees) {
      if (emp.branch_area && emp.branch_area.trim()) {
        set.add(emp.branch_area.trim())
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [employees])

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase()
    return employees.filter((emp) => {
      const matchesDept =
        deptFilter === 'all' || String(emp.department_id) === String(deptFilter)
      const matchesBranch =
        branchFilter === 'all' || (emp.branch_area || '').trim() === branchFilter
      const matchesQuery =
        !q ||
        (emp.name || '').toLowerCase().includes(q) ||
        (emp.employee_id || '').toLowerCase().includes(q) ||
        (emp.email_address || '').toLowerCase().includes(q) ||
        (emp.phone_no || '').toLowerCase().includes(q) ||
        (emp.branch_area || '').toLowerCase().includes(q) ||
        (emp.biometric_user_id || '').toLowerCase().includes(q)
      return matchesDept && matchesBranch && matchesQuery
    })
  }, [employees, deptFilter, branchFilter, search])

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const paginatedEmployees = filteredEmployees.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  const openCreateModal = () => {
    const nextNum = String(employees.length + 1).padStart(4, '0')
    setForm({
      ...EMPTY_FORM,
      employee_id: `EMP-${nextNum}`,
      biometric_user_id: String(employees.length + 101),
      department_id: departments[0]?.id ? String(departments[0].id) : '',
      shift_id: shifts[0]?.id ? String(shifts[0].id) : '',
    })
    setSelectedEmp(null)
    setFormError('')
    setModalMode('create')
  }

  const openEditModal = (emp) => {
    setSelectedEmp(emp)
    setForm({
      employee_id: emp.employee_id || '',
      name: emp.name || '',
      phone_no: emp.phone_no || '',
      email_address: emp.email_address || '',
      national_id: emp.national_id || '',
      id_expiry_date: emp.id_expiry_date || '',
      national_address: emp.national_address || '',
      passport_number: emp.passport_number || '',
      local_address: emp.local_address || '',
      home_address: emp.home_address || '',
      branch_area: emp.branch_area || '',
      biometric_user_id: emp.biometric_user_id || '',
      basic_salary: String(emp.basic_salary ?? 0),
      allowances: String(emp.allowances ?? 0),
      default_deductions: String(emp.default_deductions ?? 0),
      department_id: emp.department_id ? String(emp.department_id) : '',
      reporting_manager_id: emp.reporting_manager_id ? String(emp.reporting_manager_id) : '',
      shift_id: emp.shift_id ? String(emp.shift_id) : '',
    })
    setFormError('')
    setModalMode('edit')
  }

  const openViewModal = (emp) => {
    setSelectedEmp(emp)
    setModalMode('view')
  }

  const openImportModal = () => {
    setImportFile(null)
    setImportResult(null)
    setImportError('')
    setModalMode('import')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!form.employee_id.trim() || !form.name.trim()) {
      setFormError('Employee ID and Full Name are required.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email_address.trim())) {
      setFormError('Please enter a valid work email address.')
      return
    }
    if (form.phone_no.trim() && !/^[+\d\s()-]{7,20}$/.test(form.phone_no.trim())) {
      setFormError('Please enter a valid phone number.')
      return
    }

    const basic = Number(form.basic_salary || 0)
    const allowances = Number(form.allowances || 0)
    const deductions = Number(form.default_deductions || 0)
    if (basic < 0 || allowances < 0 || deductions < 0) {
      setFormError('Salary fields cannot be negative.')
      return
    }

    setSaving(true)

    const payload = {
      employee_id: form.employee_id.trim(),
      name: form.name.trim(),
      email_address: form.email_address.trim(),
      phone_no: form.phone_no.trim() || null,
      national_id: form.national_id.trim() || null,
      id_expiry_date: form.id_expiry_date || null,
      national_address: form.national_address.trim() || null,
      passport_number: form.passport_number.trim() || null,
      local_address: form.local_address.trim() || null,
      home_address: form.home_address.trim() || null,
      branch_area: form.branch_area.trim() || null,
      biometric_user_id: form.biometric_user_id.trim() || null,
      basic_salary: basic,
      allowances,
      default_deductions: deductions,
      department_id: form.department_id ? Number(form.department_id) : null,
      reporting_manager_id: form.reporting_manager_id ? Number(form.reporting_manager_id) : null,
      shift_id: form.shift_id ? Number(form.shift_id) : null,
    }

    try {
      if (modalMode === 'create') {
        await api.post('/employees/', payload)
        setFeedback(`Added employee ${payload.name}.`)
      } else if (modalMode === 'edit' && selectedEmp) {
        await api.put(`/employees/${selectedEmp.id}`, payload)
        setFeedback(`Updated employee ${payload.name}.`)
      }
      await refreshEmployees()
      setModalMode(null)
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to save employee record.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/employees/${deleteTarget.id}`)
      setFeedback(`Removed ${deleteTarget.name} (${deleteTarget.employee_id}).`)
      setDeleteTarget(null)
      await refreshEmployees()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete employee.')
    } finally {
      setSaving(false)
    }
  }

  const handleBulkImport = async (e) => {
    e.preventDefault()
    setImportError('')
    setImportResult(null)
    if (!importFile) {
      setImportError('Please select an .xlsx or .csv file to upload.')
      return
    }
    setImporting(true)
    try {
      const formData = new FormData()
      formData.append('file', importFile)
      formData.append('update_existing', String(updateExisting))
      formData.append('create_missing_departments', String(createMissingDepts))

      const res = await api.post('/employees/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setImportResult(res.data)
      setFeedback(
        `Bulk import finished: ${res.data.created_count} created, ${res.data.updated_count} updated, ${res.data.skipped_count} skipped.`
      )
      await refreshEmployees()
    } catch (err) {
      setImportError(err.response?.data?.detail || 'Unable to import employee spreadsheet.')
    } finally {
      setImporting(false)
    }
  }

  const handleDownloadTemplate = async () => {
    try {
      await downloadAuthorizedFile('/employees/import/template', 'employee_import_template.xlsx')
    } catch {
      setImportError('Unable to download Excel template.')
    }
  }

  const handleExportExcel = async () => {
    try {
      const params = {}
      if (deptFilter !== 'all') params.department_id = deptFilter
      if (branchFilter !== 'all') params.branch_area = branchFilter
      await downloadAuthorizedFile('/employees/export/xlsx', 'employees_directory.xlsx', params)
    } catch {
      setError('Unable to export Excel file.')
    }
  }

  const handleExportCsv = () => {
    const headers = [
      'Employee ID',
      'Name',
      'Department',
      'Branch / Area',
      'Reporting Manager',
      'Shift',
      'Biometric PIN',
      'Email',
      'Phone',
      'National ID',
      'ID Expiry Date',
      'Basic Salary',
      'Allowances',
      'Default Deductions',
      'Local Address',
    ]
    const rows = filteredEmployees.map((emp) => [
      emp.employee_id,
      emp.name,
      emp.department_name || 'Unassigned',
      emp.branch_area || '',
      emp.reporting_manager_name || '',
      emp.shift_name || '',
      emp.biometric_user_id || '',
      emp.email_address,
      emp.phone_no || '',
      emp.national_id || '',
      emp.id_expiry_date || '',
      emp.basic_salary ?? 0,
      emp.allowances ?? 0,
      emp.default_deductions ?? 0,
      emp.local_address || '',
    ])
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`).join(',')
      )
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'employees-directory.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const managerChoices = employees.filter((e) => !selectedEmp || e.id !== selectedEmp.id)
  const previewNet =
    Number(form.basic_salary || 0) +
    Number(form.allowances || 0) -
    Number(form.default_deductions || 0)

  return (
    <AppShell
      title="Employees"
      subtitle={`Directory of ${employees.length.toLocaleString()} staff members`}
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[210px] max-w-xs">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  const val = e.target.value
                  setSearch(val)
                  setPage(1)
                  if (val) setSearchParams({ q: val })
                  else setSearchParams({})
                }}
                placeholder="Search ID, name, branch, PIN..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <select
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value)
                setPage(1)
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="all">All departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.department_name} ({d.employee_count ?? 0})
                </option>
              ))}
            </select>

            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value)
                setPage(1)
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="all">All branches / areas</option>
              {branchOptions.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openImportModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100"
            >
              <Upload size={15} />
              Import Excel
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet size={15} />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download size={15} />
              CSV
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Plus size={16} />
              Add employee
            </button>
          </div>
        </div>
      }
    >
      {feedback && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <p className="p-8 text-sm text-slate-500">Loading employee directory...</p>
        ) : paginatedEmployees.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">No employees match your filter.</p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing the search query, add an employee, or bulk import from Excel.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Dept &amp; Branch</th>
                  <th className="px-4 py-3">Manager &amp; Shift</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">ID &amp; Expiry</th>
                  <th className="px-4 py-3">Base Pay</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{emp.name}</p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        {emp.employee_id}
                        {emp.biometric_user_id ? ` · PIN ${emp.biometric_user_id}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {emp.department_name || 'Unassigned'}
                      </span>
                      <p className="mt-1 text-xs text-slate-500">{emp.branch_area || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-slate-800">
                        {emp.reporting_manager_name || 'No manager'}
                      </p>
                      <p className="text-xs text-slate-500">{emp.shift_name || 'Default shift'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs text-slate-700">{emp.email_address}</p>
                      <p className="text-xs text-slate-500 tabular-nums">{emp.phone_no || '—'}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <p className="text-xs font-medium text-slate-700">{emp.national_id || '—'}</p>
                      <p className="text-xs text-slate-500">
                        {emp.id_expiry_date ? `Exp: ${emp.id_expiry_date}` : 'No expiry'}
                      </p>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <p className="text-xs font-semibold text-slate-900">
                        {formatCurrency(emp.basic_salary)}
                      </p>
                      {(Number(emp.allowances || 0) > 0 || Number(emp.default_deductions || 0) > 0) && (
                        <p className="text-[11px] text-slate-500">
                          +{Number(emp.allowances || 0).toLocaleString('en-IN')} / -{Number(emp.default_deductions || 0).toLocaleString('en-IN')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openViewModal(emp)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="View profile"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                          title="Edit employee"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(emp)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          title="Delete employee"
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

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <span className="tabular-nums">
              Showing{' '}
              <strong>
                {filteredEmployees.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}
              </strong>
              –
              <strong>
                {Math.min(currentPage * pageSize, filteredEmployees.length)}
              </strong>{' '}
              of <strong>{filteredEmployees.length.toLocaleString()}</strong> employees
            </span>

            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
            >
              <option value={15}>15 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <span className="px-2 tabular-nums">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-40"
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalMode === 'create' || modalMode === 'edit'}
        onClose={() => setModalMode(null)}
        title={modalMode === 'create' ? 'Add employee' : 'Edit employee'}
        subtitle="Identity, branch/area, reporting manager, shift, ID expiry, and salary defaults"
        size="lg"
      >
        <form id="employee-form" onSubmit={handleSave} className="space-y-5">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {formError}
            </div>
          )}

          {/* Core Identity & Organization */}
          <div>
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Identity &amp; Organization
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Employee ID *</label>
                <input
                  type="text"
                  required
                  value={form.employee_id}
                  onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Full Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Work Email *</label>
                <input
                  type="email"
                  required
                  value={form.email_address}
                  onChange={(e) => setForm({ ...form, email_address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Phone Number</label>
                <input
                  type="text"
                  value={form.phone_no}
                  onChange={(e) => setForm({ ...form, phone_no: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Department</label>
                <select
                  value={form.department_id}
                  onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
                >
                  <option value="">Unassigned</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.department_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Branch / Area</label>
                <input
                  type="text"
                  value={form.branch_area}
                  onChange={(e) => setForm({ ...form, branch_area: e.target.value })}
                  placeholder="e.g. Head Office, Warehouse B"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Reporting Manager</label>
                <select
                  value={form.reporting_manager_id}
                  onChange={(e) => setForm({ ...form, reporting_manager_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
                >
                  <option value="">None</option>
                  {managerChoices.map((mgr) => (
                    <option key={mgr.id} value={mgr.id}>
                      {mgr.employee_id} — {mgr.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Assigned Shift</label>
                <select
                  value={form.shift_id}
                  onChange={(e) => setForm({ ...form, shift_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
                >
                  <option value="">Default Company Shift</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shift_name} ({s.check_in_time?.slice(0, 5)}–{s.check_out_time?.slice(0, 5)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Biometric Device PIN</label>
                <input
                  type="text"
                  value={form.biometric_user_id}
                  onChange={(e) => setForm({ ...form, biometric_user_id: e.target.value })}
                  placeholder="e.g. 101"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
            </div>
          </div>

          {/* Salary Package (for Payroll) */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Salary Structure (Payroll Defaults)
              </h3>
              <span className="text-xs font-semibold text-teal-800 tabular-nums">
                Est. Net: {formatCurrency(previewNet)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Basic Salary</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.basic_salary}
                  onChange={(e) => setForm({ ...form, basic_salary: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Allowances</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.allowances}
                  onChange={(e) => setForm({ ...form, allowances: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Default Deductions</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.default_deductions}
                  onChange={(e) => setForm({ ...form, default_deductions: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
            </div>
          </div>

          {/* Compliance IDs & Addresses */}
          <div>
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Identification &amp; Addresses
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">National ID</label>
                <input
                  type="text"
                  value={form.national_id}
                  onChange={(e) => setForm({ ...form, national_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ID Expiry Date</label>
                <input
                  type="date"
                  value={form.id_expiry_date}
                  onChange={(e) => setForm({ ...form, id_expiry_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Passport Number</label>
                <input
                  type="text"
                  value={form.passport_number}
                  onChange={(e) => setForm({ ...form, passport_number: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">National Address</label>
                <input
                  type="text"
                  value={form.national_address}
                  onChange={(e) => setForm({ ...form, national_address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Local Address</label>
                <input
                  type="text"
                  value={form.local_address}
                  onChange={(e) => setForm({ ...form, local_address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Home Address</label>
                <input
                  type="text"
                  value={form.home_address}
                  onChange={(e) => setForm({ ...form, home_address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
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
              {saving ? 'Saving...' : modalMode === 'create' ? 'Save employee' : 'Save changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Excel Import Modal */}
      <Modal
        open={modalMode === 'import'}
        onClose={() => setModalMode(null)}
        title="Bulk import employees via Excel"
        subtitle="Upload an .xlsx or .csv file to create or update employee profiles in bulk"
        size="lg"
      >
        <form onSubmit={handleBulkImport} className="space-y-4">
          {importError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {importError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Step 1: Download Excel template</p>
              <p className="text-xs text-slate-600">
                Includes all columns (salary details, branch/area, ID expiry, reporting manager, shift, and biometric PIN).
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <FileSpreadsheet size={15} className="text-teal-700" />
              Download template (.xlsx)
            </button>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Step 2: Choose spreadsheet (.xlsx or .csv)
            </label>
            <input
              type="file"
              accept=".xlsx,.xlsm,.csv"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-teal-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-teal-800 hover:file:bg-teal-100"
            />
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 p-3.5 text-xs text-slate-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={updateExisting}
                onChange={(e) => setUpdateExisting(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Update existing employees when Employee ID already exists</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={createMissingDepts}
                onChange={(e) => setCreateMissingDepts(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Automatically create missing departments referenced in the spreadsheet</span>
            </label>
          </div>

          {importResult && (
            <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                {[
                  ['Total Rows', importResult.total_rows, 'text-slate-900'],
                  ['Created', importResult.created_count, 'text-emerald-700'],
                  ['Updated', importResult.updated_count, 'text-sky-700'],
                  ['Skipped', importResult.skipped_count, 'text-amber-700'],
                ].map(([label, val, tone]) => (
                  <div key={label} className="rounded-md bg-white p-2 border border-slate-200">
                    <p className="text-[11px] text-slate-500">{label}</p>
                    <p className={`text-lg font-bold tabular-nums ${tone}`}>{val}</p>
                  </div>
                ))}
              </div>

              {importResult.errors?.length > 0 && (
                <div className="max-h-40 overflow-y-auto rounded-md border border-rose-200 bg-white p-2.5 text-xs">
                  <p className="mb-1.5 font-semibold text-rose-700">Row warnings / errors:</p>
                  <ul className="space-y-1 text-slate-700">
                    {importResult.errors.map((err, i) => (
                      <li key={`${err.row}-${i}`}>
                        Row {err.row} ({err.employee_id || 'No ID'}): {err.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalMode(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={importing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Upload size={15} />
              {importing ? 'Importing...' : 'Run import'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      <Modal
        open={modalMode === 'view' && Boolean(selectedEmp)}
        onClose={() => setModalMode(null)}
        title={selectedEmp?.name || 'Employee details'}
        subtitle={
          selectedEmp
            ? `${selectedEmp.employee_id} · ${selectedEmp.department_name || 'Unassigned'}`
            : ''
        }
        size="lg"
      >
        {selectedEmp && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-sm">
            {[
              ['Email Address', selectedEmp.email_address],
              ['Phone Number', selectedEmp.phone_no || '—'],
              ['Department', selectedEmp.department_name || 'Unassigned'],
              ['Branch / Area', selectedEmp.branch_area || '—'],
              ['Reporting Manager', selectedEmp.reporting_manager_name || 'None'],
              ['Assigned Shift', selectedEmp.shift_name || 'Default Company Shift'],
              ['Biometric PIN', selectedEmp.biometric_user_id || '—'],
              ['National ID', selectedEmp.national_id || '—'],
              ['ID Expiry Date', selectedEmp.id_expiry_date || '—'],
              ['Passport Number', selectedEmp.passport_number || '—'],
              ['Basic Salary', formatCurrency(selectedEmp.basic_salary)],
              ['Allowances', formatCurrency(selectedEmp.allowances)],
              ['Default Deductions', formatCurrency(selectedEmp.default_deductions)],
              ['National Address', selectedEmp.national_address || '—'],
              ['Local Address', selectedEmp.local_address || '—'],
              ['Home Address', selectedEmp.home_address || '—'],
            ].map(([label, val]) => (
              <div key={label} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="mt-1 font-medium text-slate-900 break-words">{val}</dd>
              </div>
            ))}
          </dl>
        )}
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete employee"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {saving ? 'Deleting...' : 'Delete'}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Remove <strong>{deleteTarget?.name}</strong> ({deleteTarget?.employee_id}) from the directory? This action cannot be undone.
        </p>
      </Modal>
    </AppShell>
  )
}

export default Employees
