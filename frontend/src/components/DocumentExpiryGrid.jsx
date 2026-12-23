import { useMemo, useState } from 'react'
import { FileWarning, Plus, Pencil, Trash2, Search, ChevronLeft, ChevronRight } from 'lucide-react'
import Modal from './Modal'
import StatusBadge from './StatusBadge'
import api from '../services/api'

const DOCUMENT_TYPES = [
  'Passport',
  'National ID',
  'Visa',
  'Work Permit',
  'Employment Contract',
  'Health Insurance',
  'Driving License',
]

function formatDaysRemaining(days) {
  if (days < 0) return `Expired ${Math.abs(days)}d ago`
  if (days === 0) return 'Expires today'
  if (days === 1) return '1 day left'
  return `${days}d left`
}

function DocumentExpiryGrid({
  documents,
  employees = [],
  isAdminOrHr = false,
  onRefresh,
}) {
  const [windowFilter, setWindowFilter] = useState('all') // 'all' | 'expired' | '30' | '90' | 'valid'
  const [typeFilter, setTypeFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 8

  const [modalMode, setModalMode] = useState(null) // 'create' | 'edit' | null
  const [editingDoc, setEditingDoc] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [form, setForm] = useState({
    employee_id: '',
    document_type: 'Passport',
    document_number: '',
    issue_date: '',
    expiry_date: '',
    notes: '',
  })

  const counts = useMemo(() => {
    let expired = 0
    let soon30 = 0
    let upcoming90 = 0
    let valid = 0

    for (const doc of documents) {
      if (doc.days_remaining < 0) expired += 1
      else if (doc.days_remaining <= 30) soon30 += 1
      else if (doc.days_remaining <= 90) upcoming90 += 1
      else valid += 1
    }

    return {
      total: documents.length,
      expired,
      soon30,
      upcoming90,
      valid,
    }
  }, [documents])

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return documents.filter((doc) => {
      if (windowFilter === 'expired' && doc.days_remaining >= 0) return false
      if (windowFilter === '30' && (doc.days_remaining < 0 || doc.days_remaining > 30)) return false
      if (windowFilter === '90' && (doc.days_remaining <= 30 || doc.days_remaining > 90)) return false
      if (windowFilter === 'valid' && doc.days_remaining <= 90) return false
      if (typeFilter !== 'all' && doc.document_type !== typeFilter) return false

      if (q) {
        const matchEmp = (doc.employee_name || '').toLowerCase().includes(q)
        const matchCode = (doc.employee_code || '').toLowerCase().includes(q)
        const matchNum = (doc.document_number || '').toLowerCase().includes(q)
        const matchType = (doc.document_type || '').toLowerCase().includes(q)
        if (!matchEmp && !matchCode && !matchNum && !matchType) return false
      }
      return true
    })
  }, [documents, windowFilter, typeFilter, search])

  const totalPages = Math.max(1, Math.ceil(filteredDocs.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const paginatedDocs = filteredDocs.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  const openCreateModal = () => {
    setEditingDoc(null)
    setForm({
      employee_id: employees[0]?.id ? String(employees[0].id) : '',
      document_type: 'Passport',
      document_number: '',
      issue_date: '',
      expiry_date: '',
      notes: '',
    })
    setFormError('')
    setModalMode('create')
  }

  const openEditModal = (doc) => {
    setEditingDoc(doc)
    setForm({
      employee_id: String(doc.employee_id),
      document_type: doc.document_type,
      document_number: doc.document_number || '',
      issue_date: doc.issue_date || '',
      expiry_date: doc.expiry_date || '',
      notes: doc.notes || '',
    })
    setFormError('')
    setModalMode('edit')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!form.employee_id) {
      setFormError('Please select an employee.')
      return
    }
    if (!form.expiry_date) {
      setFormError('Expiry date is required.')
      return
    }
    if (form.issue_date && form.expiry_date < form.issue_date) {
      setFormError('Expiry date cannot be earlier than issue date.')
      return
    }

    setSaving(true)
    const payload = {
      employee_id: Number(form.employee_id),
      document_type: form.document_type,
      document_number: form.document_number.trim() || null,
      issue_date: form.issue_date || null,
      expiry_date: form.expiry_date,
      notes: form.notes.trim() || null,
    }

    try {
      if (modalMode === 'create') {
        await api.post('/documents/', payload)
        setFeedback('Document expiry record added.')
      } else if (modalMode === 'edit' && editingDoc) {
        await api.put(`/documents/${editingDoc.id}`, payload)
        setFeedback('Document expiry record updated.')
      }
      setModalMode(null)
      if (onRefresh) await onRefresh()
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to save document record.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (doc) => {
    try {
      await api.delete(`/documents/${doc.id}`)
      setFeedback(`Removed ${doc.document_type} record for ${doc.employee_name || 'employee'}.`)
      if (onRefresh) await onRefresh()
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to delete document record.')
    }
  }

  const summaryTabs = [
    { id: 'all', label: 'All Tracked', count: counts.total, tone: 'border-slate-200 bg-slate-50 text-slate-800' },
    { id: 'expired', label: 'Expired', count: counts.expired, tone: 'border-rose-200 bg-rose-50 text-rose-800' },
    { id: '30', label: 'Due <= 30d', count: counts.soon30, tone: 'border-amber-200 bg-amber-50 text-amber-900' },
    { id: '90', label: '31–90 Days', count: counts.upcoming90, tone: 'border-sky-200 bg-sky-50 text-sky-900' },
    { id: 'valid', label: 'Valid (> 90d)', count: counts.valid, tone: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  ]

  return (
    <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-amber-50 p-2 text-amber-700">
            <FileWarning size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isAdminOrHr ? 'Documents Expiry Grid' : 'My Document Expiries'}
            </h2>
            <p className="text-xs text-slate-600">
              {isAdminOrHr
                ? 'Track passport, national ID, visa, work permit, and contract renewal deadlines'
                : 'Upcoming document renewal dates linked to your profile'}
            </p>
          </div>
        </div>

        {isAdminOrHr && (
          <button
            type="button"
            disabled={employees.length === 0}
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Plus size={15} aria-hidden="true" />
            Add document
          </button>
        )}
      </div>

      {feedback && (
        <div className="mx-5 mt-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Urgency Summary Strip + Filters */}
      <div className="border-b border-slate-200 bg-slate-50/60 px-5 py-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {summaryTabs.map((tab) => {
            const active = windowFilter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setWindowFilter(tab.id)
                  setPage(1)
                }}
                className={`rounded-lg border px-3 py-2 text-left transition ${tab.tone} ${
                  active ? 'ring-2 ring-teal-700 ring-offset-1' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <p className="text-[11px] font-medium">{tab.label}</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums">{tab.count}</p>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search employee, doc type, or number..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs sm:text-sm text-slate-800 outline-none focus:border-teal-700"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-800 outline-none focus:border-teal-700"
          >
            <option value="all">All document types</option>
            {DOCUMENT_TYPES.map((dt) => (
              <option key={dt} value={dt}>
                {dt}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Grid Body */}
      {paginatedDocs.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm font-medium text-slate-700">
            {documents.length === 0
              ? 'No employee documents tracked yet.'
              : 'No documents match the selected filter.'}
          </p>
          {isAdminOrHr && documents.length === 0 && (
            <p className="mt-1 text-xs text-slate-600">
              {employees.length === 0
                ? 'Add employees first, then track their passport, visa, ID, and contract expiry dates here.'
                : 'Click "Add document" to start tracking passport, ID, visa, and contract expiry dates.'}
            </p>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Data Grid */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  {isAdminOrHr && <th className="px-4 py-3">Employee</th>}
                  <th className="px-4 py-3">Document Type</th>
                  <th className="px-4 py-3">Document Number</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3">Timeline</th>
                  <th className="px-4 py-3">Status</th>
                  {isAdminOrHr && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    {isAdminOrHr && (
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {doc.employee_name || `Employee #${doc.employee_id}`}
                        </p>
                        <p className="text-xs text-slate-600">
                          <span className="font-mono">{doc.employee_code || doc.employee_id}</span>
                          {doc.department_name ? ` · ${doc.department_name}` : ''}
                        </p>
                      </td>
                    )}
                    <td className="px-4 py-3 font-medium text-slate-800">{doc.document_type}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {doc.document_number || '—'}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">{doc.expiry_date}</td>
                    <td className="px-4 py-3 tabular-nums text-xs font-semibold text-slate-700">
                      {formatDaysRemaining(doc.days_remaining)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={doc.expiry_status} />
                    </td>
                    {isAdminOrHr && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(doc)}
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-teal-50 hover:text-teal-800"
                            title="Renew or edit document"
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(doc)}
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                            title="Delete document"
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {paginatedDocs.map((doc) => (
              <div key={doc.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{doc.document_type}</p>
                    {isAdminOrHr && (
                      <p className="text-xs text-slate-600">
                        {doc.employee_name} ({doc.employee_code})
                      </p>
                    )}
                  </div>
                  <StatusBadge status={doc.expiry_status} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="font-mono">{doc.document_number || 'No number'}</span>
                  <span className="tabular-nums font-medium text-slate-800">
                    {doc.expiry_date} ({formatDaysRemaining(doc.days_remaining)})
                  </span>
                </div>

                {isAdminOrHr && (
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(doc)}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      Renew / Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(doc)}
                      className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
              <span className="tabular-nums">
                Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredDocs.length)} of {filteredDocs.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 disabled:opacity-40"
                >
                  <ChevronLeft size={13} aria-hidden="true" /> Prev
                </button>
                <span className="px-1.5 tabular-nums">
                  {currentPage}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 disabled:opacity-40"
                >
                  Next <ChevronRight size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add / Renew Document Modal */}
      <Modal
        open={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={modalMode === 'create' ? 'Add employee document' : 'Renew or edit document'}
        subtitle="Track compliance and renewal deadlines"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-800">Employee *</label>
            <select
              required
              value={form.employee_id}
              onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-700"
            >
              <option value="">Select employee</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employee_id} — {emp.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-800">Document Type *</label>
              <select
                value={form.document_type}
                onChange={(e) => setForm({ ...form, document_type: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-700"
              >
                {DOCUMENT_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-800">Document Number</label>
              <input
                type="text"
                value={form.document_number}
                onChange={(e) => setForm({ ...form, document_number: e.target.value })}
                placeholder="e.g. P7281940"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-800">Issue Date</label>
              <input
                type="date"
                value={form.issue_date}
                onChange={(e) => setForm({ ...form, issue_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-800">Expiry Date *</label>
              <input
                type="date"
                required
                value={form.expiry_date}
                onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-800">Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Issuing authority or renewal remarks"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-700"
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
              {saving ? 'Saving...' : modalMode === 'create' ? 'Save document' : 'Update document'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  )
}

export default DocumentExpiryGrid

