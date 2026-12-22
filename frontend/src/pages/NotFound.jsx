import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { usePageMeta } from '../utils/usePageMeta'
import { getToken } from '../utils/auth'

function NotFound() {
  usePageMeta(
    'Page Not Found',
    'The page you requested could not be found in CompanyHRMS.'
  )

  const signedIn = Boolean(getToken())

  return (
    <div className="min-h-screen bg-[#f5f6f8] flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <img
          src="/favicon.svg"
          alt="CompanyHRMS logo"
          className="mx-auto h-12 w-12 rounded-xl"
        />
        <p className="mt-5 text-sm font-semibold text-teal-800">Error 404</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The page you are looking for does not exist or may have moved.
        </p>

        <Link
          to={signedIn ? '/' : '/login'}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition"
        >
          <span>{signedIn ? 'Return to Dashboard' : 'Sign in to HR Portal'}</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>

        <div className="mt-6 flex items-center justify-center gap-4 text-xs text-slate-600">
          <Link to="/privacy" className="hover:underline">
            Privacy Policy
          </Link>
          <span>·</span>
          <Link to="/terms" className="hover:underline">
            Terms &amp; Conditions
          </Link>
        </div>
      </div>
    </div>
  )
}

export default NotFound

