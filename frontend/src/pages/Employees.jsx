import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Search,
  Plus,
  Download,
  Pencil,
  Trash2,
  Eye,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import api from '../services/api'

const EMPTY_FORM = {
  employee_id: '',
  name: '',
  phone_no: '',
  email_address: '',
  national_id: '',
  national_address: '',
  passport_number: '',
  local_address: '',
  home_address: '',
  department_id: '',
}

function Employees() {
  const [searchParams, setSearchParams] = useSearchParams()

  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const [search, setSearch] = useState(() => searchParams.get('q') || '')
  const [deptFilter, setDeptFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const [modalMode, setModalMode] = useState(null) // 'create' | 'edit' | 'view' | null
  const [selectedEmp, setSelectedEmp] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const refreshEmployees = async () => {
    const [empRes, deptRes] = await Promise.all([
      api.get('/employees/'),
      api.get('/departments/'),
    ])
    setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
    setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.departments || [])
  }

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const [empRes, deptRes] = await Promise.all([
          api.get('/employees/'),
          api.get('/departments/'),
        ])
        if (!active) return
        setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
        setDepartments(Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.departments || [])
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

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase()
    return employees.filter((emp) => {
      const matchesDept =
        deptFilter === 'all' || String(emp.department_id) === String(deptFilter)
      const matchesQuery =
        !q ||
        (emp.name || '').toLowerCase().includes(q) ||
        (emp.employee_id || '').toLowerCase().includes(q) ||
        (emp.email_address || '').toLowerCase().includes(q) ||
        (emp.phone_no || '').toLowerCase().includes(q)
      return matchesDept && matchesQuery
    })
  }, [employees, deptFilter, search])

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const paginatedEmployees = filteredEmployees.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  const openCreateModal = () => {
    setForm({
      ...EMPTY_FORM,
      employee_id: `EMP-${String(employees.length + 1).padStart(4, '0')}`,
      department_id: departments[0]?.id ? String(departments[0].id) : '',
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
      national_address: emp.national_address || '',
      passport_number: emp.passport_number || '',
      local_address: emp.local_address || '',
      home_address: emp.home_address || '',
      department_id: emp.department_id ? String(emp.department_id) : '',
    })
    setFormError('')
    setModalMode('edit')
  }

  const openViewModal = (emp) => {
    setSelectedEmp(emp)
    setModalMode('view')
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

    setSaving(true)

    const payload = {
      ...form,
      employee_id: form.employee_id.trim(),
      name: form.name.trim(),
      email_address: form.email_address.trim(),
      department_id: form.department_id ? Number(form.department_id) : null,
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

  const handleExportCsv = () => {
    const headers = [
      'Employee ID',
      'Name',
      'Department',
      'Email',
      'Phone',
      'National ID',
      'Local Address',
    ]
    const rows = filteredEmployees.map((emp) => [
      emp.employee_id,
      emp.name,
      emp.department_name || 'Unassigned',
      emp.email_address,
      emp.phone_no,
      emp.national_id,
      emp.local_address,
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

  return (
    <AppShell
      title="Employees"
      subtitle={`Directory of ${employees.length.toLocaleString()} staff members`}
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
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
                placeholder="Search ID, name, email, or phone..."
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
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download size={15} />
              Export CSV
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
              Try clearing the search query or add a new employee profile.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Employee ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">National ID</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      {emp.employee_id}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{emp.name}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {emp.department_name || 'Unassigned'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{emp.email_address}</td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">{emp.phone_no}</td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">{emp.national_id || '—'}</td>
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
        subtitle="Core profile & identity fields matching the FastAPI Employee schema"
        size="lg"
      >
        <form id="employee-form" onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Employee ID *
              </label>
              <input
                type="text"
                required
                value={form.employee_id}
                onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Work Email *
              </label>
              <input
                type="email"
                required
                value={form.email_address}
                onChange={(e) => setForm({ ...form, email_address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Phone Number
              </label>
              <input
                type="text"
                value={form.phone_no}
                onChange={(e) => setForm({ ...form, phone_no: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Department
              </label>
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
                National ID
              </label>
              <input
                type="text"
                value={form.national_id}
                onChange={(e) => setForm({ ...form, national_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Passport Number
              </label>
              <input
                type="text"
                value={form.passport_number}
                onChange={(e) => setForm({ ...form, passport_number: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                National Address
              </label>
              <input
                type="text"
                value={form.national_address}
                onChange={(e) => setForm({ ...form, national_address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Local Address
              </label>
              <input
                type="text"
                value={form.local_address}
                onChange={(e) => setForm({ ...form, local_address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Home / Permanent Address
              </label>
              <input
                type="text"
                value={form.home_address}
                onChange={(e) => setForm({ ...form, home_address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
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

      {/* View Modal */}
      <Modal
        open={modalMode === 'view' && Boolean(selectedEmp)}
        onClose={() => setModalMode(null)}
        title={selectedEmp?.name || 'Employee details'}
        subtitle={selectedEmp ? `${selectedEmp.employee_id} · ${selectedEmp.department_name || 'Unassigned'}` : ''}
      >
        {selectedEmp && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {[
              ['Email Address', selectedEmp.email_address],
              ['Phone Number', selectedEmp.phone_no],
              ['Department', selectedEmp.department_name || 'Unassigned'],
              ['National ID', selectedEmp.national_id || '—'],
              ['Passport Number', selectedEmp.passport_number || '—'],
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
