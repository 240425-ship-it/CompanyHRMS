
import { useEffect, useState } from 'react'
import api from '../services/api'
import { Building2, ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

function Departments() {
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const navigate = useNavigate()

  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const response = await api.get('/departments/')
        const data = Array.isArray(response.data)
          ? response.data
          : response.data.departments || []

        setDepartments(data)
      } catch (err) {
        console.error('Error fetching departments:', err)
        setError('Unable to load departments.')
      } finally {
        setLoading(false)
      }
    }

    fetchDepartments()
  }, [])

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="max-w-6xl mx-auto">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-blue-600 mb-6"
        >
          <ArrowLeft size={18} />
          Back to Dashboard
        </button>

        <div className="flex items-center gap-3 mb-6">
          <Building2 size={30} className="text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-800">
              Departments
            </h1>
            <p className="text-sm text-slate-500">
              Manage company departments
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          {loading ? (
            <p className="p-6 text-slate-500">Loading departments...</p>
          ) : error ? (
            <p className="p-6 text-red-500">{error}</p>
          ) : departments.length === 0 ? (
            <p className="p-6 text-slate-500">No departments found.</p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="p-4">Department ID</th>
                  <th className="p-4">Department Name</th>
                  <th className="p-4">Description</th>
                  <th className="p-4">Employees</th>
                </tr>
              </thead>

              <tbody>
                {departments.map((department) => (
                  <tr
                    key={department.id || department.department_id}
                    className="border-t border-slate-100"
                  >
                    <td className="p-4">{department.department_id}</td>
                    <td className="p-4 font-medium">
                      {department.department_name}
                    </td>
                    <td className="p-4">{department.description || '—'}</td>
                    <td className="p-4">{department.employee_count ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <p className="text-sm text-slate-500 mt-4">
          Total departments: {departments.length}
        </p>
      </div>
    </div>
  )
}

export default Departments
