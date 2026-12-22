import { useEffect, useMemo, useState } from 'react'
import { Users, ShieldCheck, UserCheck, Search, Plus } from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import StatusBadge from '../components/StatusBadge'
import api, {
  createUserAccount,
  getUsers,
  updateUserRole,
  updateUserStatus,
} from '../services/api'
import { getCurrentSessionUser } from '../utils/auth'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function UsersPage() {
  const session = getCurrentSessionUser()
  const isAdmin = session?.role === 'Admin'

  const [users, setUsers] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [updatingUser, setUpdatingUser] = useState(null)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')

  const [createOpen, setCreateOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    employee_id: '',
    username: '',
    email: '',
    password: '',
    role: 'Employee',
  })

  const refreshData = async () => {
    const [userList, empRes] = await Promise.all([
      getUsers(),
      api.get('/employees/'),
    ])
    setUsers(userList)
    setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
  }

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const [userList, empRes] = await Promise.all([
          getUsers(),
          api.get('/employees/'),
        ])
        if (!active) return
        setUsers(userList)
        setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
      } catch (err) {
        if (active) {
          setError(err.response?.data?.detail || 'Failed to load users.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [])

  const linkedEmployeeIds = useMemo(() => {
    return new Set(users.map((u) => u.employee_id).filter(Boolean))
  }, [users])

  const unlinkedEmployees = useMemo(() => {
    return employees.filter((emp) => !linkedEmployeeIds.has(emp.id))
  }, [employees, linkedEmployeeIds])

  const employeeMap = useMemo(() => {
    const map = new Map()
    for (const emp of employees) {
      map.set(emp.id, emp)
    }
    return map
  }, [employees])

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false
      if (q && !u.username.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [users, search, roleFilter])

  const openCreateModal = () => {
    setForm({
      employee_id: '',
      username: '',
      email: '',
      password: '',
      role: 'Employee',
    })
    setFormError('')
    setCreateOpen(true)
  }

  const handleSelectEmployee = (empIdStr) => {
    if (!empIdStr) {
      setForm((prev) => ({ ...prev, employee_id: '' }))
      return
    }
    const emp = employeeMap.get(Number(empIdStr))
    if (!emp) return
    const suggestedUser = emp.email_address
      ? emp.email_address.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '')
      : emp.employee_id.toLowerCase()

    setForm((prev) => ({
      ...prev,
      employee_id: empIdStr,
      email: prev.email || emp.email_address || '',
      username: prev.username || suggestedUser,
    }))
  }

  const handleCreateUser = async (e) => {
    e.preventDefault()
    setFormError('')

    if (form.username.trim().length < 3) {
      setFormError('Username must be at least 3 characters.')
      return
    }
    if (!EMAIL_RE.test(form.email.trim())) {
      setFormError('Enter a valid email address.')
      return
    }
    if (form.password.length < 8) {
      setFormError('Password must contain at least 8 characters.')
      return
    }

    setSaving(true)
    try {
      await createUserAccount({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        employee_id: form.employee_id ? Number(form.employee_id) : null,
      })
      setMessage(`User account '${form.username.trim()}' created.`)
      setCreateOpen(false)
      await refreshData()
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Failed to create user account.')
    } finally {
      setSaving(false)
    }
  }

  const handleRoleChange = async (userId, role) => {
    try {
      setUpdatingUser(userId)
      setError('')
      setMessage('')
      await updateUserRole(userId, role)
      setMessage('User role updated.')
      await refreshData()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to update user role.')
    } finally {
      setUpdatingUser(null)
    }
  }

  const handleStatusChange = async (userId, isActive) => {
    try {
      setUpdatingUser(userId)
      setError('')
      setMessage('')
      await updateUserStatus(userId, isActive)
      setMessage(isActive ? 'User activated.' : 'User deactivated.')
      await refreshData()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to update user status.')
    } finally {
      setUpdatingUser(null)
    }
  }

  return (
    <AppShell
      title="Users & Roles"
      subtitle="Provision staff logins, assign roles, and manage portal access"
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search username or email..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="all">All roles</option>
              <option value="Admin">Admin</option>
              <option value="HR">HR</option>
              <option value="Employee">Employee</option>
            </select>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <Plus size={16} aria-hidden="true" />
            Create user
          </button>
        </div>
      }
    >
      {message && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Total Users</span>
            <Users size={18} className="text-teal-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{users.length}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Admin / HR</span>
            <ShieldCheck size={18} className="text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {users.filter((u) => ['Admin', 'HR'].includes(u.role)).length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Active Accounts</span>
            <UserCheck size={18} className="text-sky-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {users.filter((u) => u.is_active).length}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <p className="p-8 text-sm text-slate-600">Loading users...</p>
        ) : filteredUsers.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-600">No users match your filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Linked Employee</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((user) => {
                  const linkedEmp = user.employee_id ? employeeMap.get(user.employee_id) : null
                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 tabular-nums text-slate-600">{user.id}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{user.username}</td>
                      <td className="px-4 py-3 text-slate-700">{user.email}</td>
                      <td className="px-4 py-3">
                        <select
                          value={user.role}
                          disabled={updatingUser === user.id}
                          onChange={(e) => handleRoleChange(user.id, e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-teal-600"
                        >
                          <option value="Employee">Employee</option>
                          <option value="HR">HR</option>
                          <option value="Admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {linkedEmp
                          ? `${linkedEmp.name} (${linkedEmp.employee_id})`
                          : user.employee_id ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={user.is_active ? 'Active' : 'Inactive'} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={updatingUser === user.id}
                          onClick={() => handleStatusChange(user.id, !user.is_active)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                            user.is_active
                              ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {updatingUser === user.id
                            ? 'Updating...'
                            : user.is_active
                              ? 'Deactivate'
                              : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create User Modal (Admin/HR) */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create user account"
        subtitle="Provision a portal login and optionally link it to an employee record"
        size="sm"
      >
        <form onSubmit={handleCreateUser} noValidate className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-800">
              Link Employee Profile
            </label>
            <select
              value={form.employee_id}
              onChange={(e) => handleSelectEmployee(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="">No employee linked (Admin / HR standalone)</option>
              {unlinkedEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employee_id} — {emp.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-800">
                Username *
              </label>
              <input
                type="text"
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="e.g. rahul.v"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-800">
                Role *
              </label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                <option value="Employee">Employee</option>
                <option value="HR">HR</option>
                {isAdmin && <option value="Admin">Admin</option>}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-800">
              Work Email *
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="name@company.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-800">
              Initial Password (min. 8 chars) *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Temporary password"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create user'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  )
}

export default UsersPage
