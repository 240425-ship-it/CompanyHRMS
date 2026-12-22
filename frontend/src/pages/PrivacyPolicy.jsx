import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { usePageMeta } from '../utils/usePageMeta'
import { getToken } from '../utils/auth'

function PrivacyPolicy() {
  usePageMeta(
    'Privacy Policy',
    'How CompanyHRMS collects, secures, and manages employee and HR operational records.'
  )

  const signedIn = Boolean(getToken())

  return (
    <div className="min-h-screen bg-[#f5f6f8] px-4 py-10 text-slate-800">
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-6 mb-6">
          <div className="flex items-center gap-3">
            <img
              src="/favicon.svg"
              alt="CompanyHRMS logo"
              className="h-9 w-9 rounded-lg"
            />
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Privacy Policy</h1>
              <p className="text-xs text-slate-600">Last updated: December 23, 2026</p>
            </div>
          </div>

          <Link
            to={signedIn ? '/' : '/login'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            {signedIn ? 'Back to Dashboard' : 'Back to Sign In'}
          </Link>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-slate-700">
          <section>
            <h2 className="text-base font-semibold text-slate-900">1. Information We Collect</h2>
            <p className="mt-2">
              CompanyHRMS processes workforce information entered by authorized HR administrators and employees, including names, employee IDs, contact details, department assignments, attendance timestamps, leave requests, and payroll figures.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900">2. How Information Is Used</h2>
            <p className="mt-2">
              Data is used strictly for internal human resource administration: maintaining staff directories, tracking attendance, approving leave requests, generating salary statements, and enforcing role-based access control.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900">3. Security &amp; Data Storage</h2>
            <p className="mt-2">
              Credentials are stored exclusively on the backend server using bcrypt password hashing and signed JWT authentication tokens. Database traffic to PostgreSQL is encrypted over TLS/SSL. No database secrets or private keys are exposed in frontend code.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900">4. Browser Storage &amp; Analytics</h2>
            <p className="mt-2">
              Essential browser storage holds your active authentication token (`access_token`) and consent preference. Optional analytics only activates if you explicitly choose &ldquo;Accept all&rdquo; in the cookie banner.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900">5. Employee Rights &amp; Contact</h2>
            <p className="mt-2">
              Employees may review their linked profile, attendance, leave history, and payroll records in the self-service portal, or request corrections through their Human Resources department.
            </p>
          </section>
        </div>

        <div className="mt-8 border-t border-slate-200 pt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <span>CompanyHRMS Workforce Portal</span>
          <div className="flex items-center gap-4">
            <Link to="/terms" className="font-medium text-teal-800 hover:underline">
              Terms &amp; Conditions
            </Link>
            <Link to="/login" className="font-medium text-teal-800 hover:underline">
              Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

export default PrivacyPolicy

