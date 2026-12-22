
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BriefcaseBusiness, ArrowLeft } from 'lucide-react'
import api from '../services/api'

function Recruitment() {
  const navigate = useNavigate()

  const [recruitments, setRecruitments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchRecruitments = async () => {
      try {
        const response = await api.get('/recruitments/')
        const data = response.data

        setRecruitments(
          Array.isArray(data) ? data : data.recruitments || []
        )
      } catch (err) {
        setError('Unable to load recruitment records.')
      } finally {
        setLoading(false)
      }
    }

    fetchRecruitments()
  }, [])

  return (
    <div className="min-h-screen bg-slate-100 p-6 md:p-10">
      <div className="max-w-7xl mx-auto">

        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-blue-600 mb-6 hover:text-blue-800"
        >
          <ArrowLeft size={18} />
          Back to Dashboard
        </button>

        <div className="flex items-center gap-3 mb-8">
          <div className="bg-blue-600 text-white p-3 rounded-xl">
            <BriefcaseBusiness size={26} />
          </div>

          <div>
            <h1 className="text-3xl font-bold text-slate-800">
              Recruitment Management
            </h1>
            <p className="text-slate-500">
              View and manage job vacancies
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-5 mb-6">
          <p className="text-slate-500 text-sm">
            Total Job Openings
          </p>

          <h2 className="text-3xl font-bold text-slate-800 mt-2">
            {recruitments.length}
          </h2>
        </div>

        <div className="bg-white rounded-xl shadow-sm overflow-x-auto">

          {loading ? (
            <p className="p-8 text-center text-slate-500">
              Loading recruitment records...
            </p>
          ) : error ? (
            <p className="p-8 text-center text-red-500">
              {error}
            </p>
          ) : recruitments.length === 0 ? (
            <p className="p-8 text-center text-slate-500">
              No recruitment records found.
            </p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-4">Job Title</th>
                  <th className="p-4">Department</th>
                  <th className="p-4">Vacancies</th>
                  <th className="p-4">Employment Type</th>
                  <th className="p-4">Location</th>
                  <th className="p-4">Deadline</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>

              <tbody>
                {recruitments.map((job) => (
                  <tr
                    key={job.id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="p-4 font-medium">
                      {job.job_title}
                    </td>

                    <td className="p-4">{job.department}</td>
                    <td className="p-4">{job.vacancies}</td>
                    <td className="p-4">{job.employment_type}</td>
                    <td className="p-4">{job.location}</td>
                    <td className="p-4">{job.application_deadline}</td>

                    <td className="p-4">
                      <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-xs">
                        {job.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

        </div>
      </div>
    </div>
  )
}

export default Recruitment
