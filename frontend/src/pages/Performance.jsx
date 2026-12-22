
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'

function Performance() {
  const navigate = useNavigate()

  const [performances, setPerformances] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchPerformances = async () => {
      try {
        const response = await api.get('/performances/')
        setPerformances(response.data)
      } catch (err) {
        console.error('Error fetching performances:', err)
        setError('Unable to load performance records.')
      } finally {
        setLoading(false)
      }
    }

    fetchPerformances()
  }, [])

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-7xl">

        <button
          onClick={() => navigate('/')}
          className="mb-6 rounded-lg bg-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-300"
        >
          ← Back to Dashboard
        </button>

        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-800">
            Performance Management
          </h1>
          <p className="mt-2 text-slate-500">
            Manage and view employee performance reviews.
          </p>
        </div>

        <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
          <p className="text-sm text-slate-500">Total Performance Reviews</p>
          <h2 className="mt-2 text-3xl font-bold text-blue-600">
            {performances.length}
          </h2>
        </div>

        <div className="overflow-x-auto rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold text-slate-800">
            Performance Records
          </h2>

          {loading ? (
            <p className="text-slate-500">Loading performance records...</p>
          ) : error ? (
            <p className="text-red-500">{error}</p>
          ) : performances.length === 0 ? (
            <p className="text-slate-500">No performance records found.</p>
          ) : (
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="p-3">ID</th>
                  <th className="p-3">Employee ID</th>
                  <th className="p-3">Review Date</th>
                  <th className="p-3">Reviewer</th>
                  <th className="p-3">Rating</th>
                  <th className="p-3">Strengths</th>
                  <th className="p-3">Areas for Improvement</th>
                  <th className="p-3">Feedback</th>
                </tr>
              </thead>

              <tbody>
                {performances.map((performance) => (
                  <tr
                    key={performance.id}
                    className="border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="p-3">{performance.id}</td>
                    <td className="p-3">{performance.employee_id}</td>
                    <td className="p-3">{performance.review_date}</td>
                    <td className="p-3">{performance.reviewer_name}</td>
                    <td className="p-3 font-semibold text-blue-600">
                      {performance.rating}/5
                    </td>
                    <td className="p-3">{performance.strengths}</td>
                    <td className="p-3">
                      {performance.areas_for_improvement}
                    </td>
                    <td className="p-3">{performance.feedback}</td>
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

export default Performance
