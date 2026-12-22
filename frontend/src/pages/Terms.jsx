import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { usePageMeta } from '../utils/usePageMeta'
import { getToken } from '../utils/auth'

function Terms() {
  usePageMeta(
    'Terms and Conditions',
    'Terms governing authorized access and acceptable use of the CompanyHRMS portal.'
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
              <h1 className="text-2xl font-bold text-slate-900">Terms &amp; Conditions</h1>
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
            <h2 className="text-base font-semibold text-slate-900">1. Authorized Access</h2>
            <p className="mt-2">
              Access to CompanyHRMS is restricted to authorized employees, HR personnel, and system administrators. You are responsible for keeping your password confidential and signing out on shared devices.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900">2. Role Permissions &amp; Confidentiality</h2>
            <p className="mt-2">
              Admin and HR accounts have elevated access to employee directories, compensation, and leave approvals. All personnel and payroll information must be handled strictly in accordance with company confidentiality policies.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900">3. Acceptable Use</h2>
            <p className="mt-2">
              Automated scraping, credential stuffing, unauthorized role escalation, or tampering with attendance and payroll records is prohibited and subject to rate limiting and audit logging.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900">4. Accuracy of Records</h2>
            <p className="mt-2">
              Employees should report discrepancies in profile details, leave balances, attendance timestamps, or payslips to HR promptly so records can be corrected.
            </p>
          </section>
        </div>

        <div className="mt-8 border-t border-slate-200 pt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <span>CompanyHRMS Workforce Portal</span>
          <div className="flex items-center gap-4">
            <Link to="/privacy" className="font-medium text-teal-800 hover:underline">
              Privacy Policy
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

export default Terms

