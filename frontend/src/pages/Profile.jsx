
import { useEffect, useState } from 'react'
import api from '../services/api'
import {
  UserRound,
  Mail,
  Phone,
  Building2,
  BadgeCheck,
  Hash,
  AlertCircle
} from 'lucide-react'

function Profile() {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await api.get('/users/me/profile')
        setProfile(response.data)
      } catch (err) {
        setError(
          err.response?.data?.detail ||
          'Unable to load employee profile'
        )
      } finally {
        setLoading(false)
      }
    }

    fetchProfile()
  }, [])

  if (loading) {
    return <div className="p-8 text-gray-600">Loading profile...</div>
  }

  if (error) {
    return (
      <div className="m-6 rounded-lg bg-red-50 p-4 text-red-700">
        <AlertCircle className="mr-2 inline" size={18} />
        {error}
      </div>
    )
  }

  const employee = profile.employee

  const details = [
    { label: 'Employee ID', value: employee.employee_id, icon: Hash },
    { label: 'Full Name', value: employee.name, icon: UserRound },
    { label: 'Email Address', value: employee.email_address, icon: Mail },
    { label: 'Phone Number', value: employee.phone_no, icon: Phone },
    { label: 'Department', value: employee.department_name, icon: Building2 },
    { label: 'Username', value: profile.username, icon: UserRound },
    { label: 'Account Role', value: profile.role, icon: BadgeCheck }
  ]

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-5xl">

        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-800">
            My Profile
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            View your personal and employment information.
          </p>
        </div>

        <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-100 text-blue-700">
              <UserRound size={32} />
            </div>

            <div>
              <h2 className="text-xl font-semibold text-gray-800">
                {employee.name}
              </h2>
              <p className="text-sm text-gray-500">
                {employee.employee_id}
              </p>
              <span className="mt-2 inline-block rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                Active Account
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-semibold text-gray-800">
            Employee Information
          </h2>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {details.map((item) => {
              const Icon = item.icon

              return (
                <div
                  key={item.label}
                  className="flex items-start gap-3 rounded-lg border border-gray-100 p-4"
                >
                  <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                    <Icon size={20} />
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs text-gray-500">
                      {item.label}
                    </p>
                    <p className="mt-1 break-words font-medium text-gray-800">
                      {item.value || 'Not provided'}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

      </div>
    </div>
  )
}

export default Profile
