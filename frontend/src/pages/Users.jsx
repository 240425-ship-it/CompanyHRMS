
import { useEffect, useState } from 'react'
import { Users, ShieldCheck, UserCheck } from 'lucide-react'

import {
  getUsers,
  updateUserRole,
  updateUserStatus
} from '../services/api'

function UsersPage() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [updatingUser, setUpdatingUser] = useState(null)

  const fetchUsers = async () => {
    try {
      setError('')
      const data = await getUsers()
      setUsers(data)
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Failed to load users.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchUsers()
  }, [])

  const handleRoleChange = async (userId, role) => {
    try {
      setUpdatingUser(userId)
      setError('')
      setMessage('')

      await updateUserRole(userId, role)

      setMessage('User role updated successfully.')
      await fetchUsers()
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Failed to update user role.'
      )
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

      setMessage(
        isActive
          ? 'User activated successfully.'
          : 'User deactivated successfully.'
      )

      await fetchUsers()
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Failed to update user status.'
      )
    } finally {
      setUpdatingUser(null)
    }
  }

  if (loading) {
    return <div className="p-6">Loading users...</div>
  }

  if (error && users.length === 0) {
    return <div className="p-6 text-red-600">{error}</div>
  }

  return (
    <div className="p-6 space-y-6">

      <div>
        <h1 className="text-2xl font-bold text-gray-800">
          User & Role Management
        </h1>
        <p className="text-gray-500">
          View and manage registered system users.
        </p>
      </div>

      {message && (
        <div className="p-3 rounded-lg bg-green-100 text-green-700">
          {message}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-100 text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        <div className="bg-white p-5 rounded-xl shadow-sm">
          <Users className="text-blue-600 mb-2" />
          <p className="text-gray-500">Total Users</p>
          <h2 className="text-2xl font-bold">{users.length}</h2>
        </div>

        <div className="bg-white p-5 rounded-xl shadow-sm">
          <ShieldCheck className="text-green-600 mb-2" />
          <p className="text-gray-500">Admin / HR</p>
          <h2 className="text-2xl font-bold">
            {users.filter(user =>
              ['Admin', 'HR'].includes(user.role)
            ).length}
          </h2>
        </div>

        <div className="bg-white p-5 rounded-xl shadow-sm">
          <UserCheck className="text-purple-600 mb-2" />
          <p className="text-gray-500">Active Users</p>
          <h2 className="text-2xl font-bold">
            {users.filter(user => user.is_active).length}
          </h2>
        </div>

      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">

        <div className="p-5 border-b">
          <h2 className="text-lg font-semibold">
            Registered Users
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">

            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="p-4">ID</th>
                <th className="p-4">Username</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4">Employee ID</th>
                <th className="p-4">Status</th>
                <th className="p-4">Actions</th>
              </tr>
            </thead>

            <tbody>
              {users.map(user => (
                <tr key={user.id} className="border-t">

                  <td className="p-4">{user.id}</td>

                  <td className="p-4 font-medium">
                    {user.username}
                  </td>

                  <td className="p-4">
                    {user.email}
                  </td>

                  <td className="p-4">
                    <select
                      value={user.role}
                      disabled={updatingUser === user.id}
                      onChange={(e) =>
                        handleRoleChange(user.id, e.target.value)
                      }
                      className="border rounded-lg p-2 bg-white"
                    >
                      <option value="Employee">Employee</option>
                      <option value="HR">HR</option>
                      <option value="Admin">Admin</option>
                    </select>
                  </td>

                  <td className="p-4">
                    {user.employee_id ?? '—'}
                  </td>

                  <td className="p-4">
                    <span
                      className={`px-3 py-1 rounded-full text-sm ${
                        user.is_active
                          ? 'bg-green-100 text-green-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {user.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>

                  <td className="p-4">
                    <button
                      disabled={updatingUser === user.id}
                      onClick={() =>
                        handleStatusChange(user.id, !user.is_active)
                      }
                      className={`px-3 py-2 rounded-lg text-white text-sm disabled:opacity-50 ${
                        user.is_active
                          ? 'bg-red-600 hover:bg-red-700'
                          : 'bg-green-600 hover:bg-green-700'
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
              ))}
            </tbody>

          </table>
        </div>

        {users.length === 0 && (
          <p className="p-6 text-center text-gray-500">
            No users found.
          </p>
        )}

      </div>
    </div>
  )
}

export default UsersPage
