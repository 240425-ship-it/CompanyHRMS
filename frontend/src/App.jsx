import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import CookieConsent from './components/CookieConsent'
import ErrorBoundary from './components/ErrorBoundary'
import { getToken, getUserRole } from './utils/auth'
import { trackPageView } from './utils/analytics'
import { usePageMeta } from './utils/usePageMeta'

const Login = lazy(() => import('./pages/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Profile = lazy(() => import('./pages/Profile'))
const Employees = lazy(() => import('./pages/Employees'))
const Departments = lazy(() => import('./pages/Departments'))
const Positions = lazy(() => import('./pages/Positions'))
const Branches = lazy(() => import('./pages/Branches'))
const Payroll = lazy(() => import('./pages/Payroll'))
const Attendance = lazy(() => import('./pages/Attendance'))
const Devices = lazy(() => import('./pages/Devices'))
const LeaveManagement = lazy(() => import('./pages/LeaveManagement'))
const Recruitment = lazy(() => import('./pages/Recruitment'))
const Training = lazy(() => import('./pages/Training'))
const Performance = lazy(() => import('./pages/Performance'))
const Users = lazy(() => import('./pages/Users'))
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'))
const Terms = lazy(() => import('./pages/Terms'))
const NotFound = lazy(() => import('./pages/NotFound'))

const ROUTE_META = {
  '/login': ['Sign In', 'Sign in to the CompanyHRMS workforce and HR portal.'],
  '/': ['Dashboard', 'Overview of workforce headcount, attendance, leaves, and payroll.'],
  '/profile': ['My Profile', 'View your employee details, attendance summary, leaves, and payslips.'],
  '/employees': ['Employees', 'Manage company employee profiles, positions, branches, and directory exports.'],
  '/departments': ['Departments', 'Manage company departments and staff distribution.'],
  '/positions': ['Positions & Designations', 'Manage company job positions and designations.'],
  '/branches': ['Branch / Area', 'Manage company branches, sites, and work areas.'],
  '/attendance': ['Attendance', 'Daily check-ins, manual punch indicators, and exportable attendance reports.'],
  '/attendance/timetables': ['Timetables', 'Configure Flexible & Normal attendance timetables and rollover cutoffs.'],
  '/attendance/shifts': ['Shifts', 'Manage company shifts and weekly working days.'],
  '/attendance/assign-schedule': ['Assign Schedule', 'Assign shifts and timetables to employees individually or in bulk.'],
  '/attendance/manual-punch': ['Manual Punch', 'Enter manual attendance punches clearly tagged in reports.'],
  '/attendance/rules': ['Attendance Rules', 'Configure priority attendance rules, holidays, and payroll snapshot locking.'],
  '/devices': ['Biometric Devices', 'Register biometric terminals, punch attendance, and sync device logs.'],
  '/leaves': ['Leave Management', 'Submit, review, and approve employee leave requests.'],
  '/payroll': ['Payroll', 'Manage monthly salaries, disbursements, and employee payslips.'],
  '/users': ['Users & Roles', 'Manage system user accounts, roles, and access status.'],
  '/recruitments': ['Recruitment', 'Manage open job positions and hiring pipelines.'],
  '/training': ['Training', 'Schedule and track employee workshops and training sessions.'],
  '/performance': ['Performance', 'Record and review employee performance evaluations.'],
  '/privacy': ['Privacy Policy', 'CompanyHRMS privacy and workforce data protection policy.'],
  '/terms': ['Terms & Conditions', 'Terms governing authorized use of the CompanyHRMS portal.'],
}

function RouteObserver() {
  const { pathname } = useLocation()
  const [title, desc] = ROUTE_META[pathname] || [
    'Page Not Found',
    'The requested page could not be found in CompanyHRMS.',
  ]

  usePageMeta(title, desc)

  useEffect(() => {
    trackPageView(pathname)
  }, [pathname])

  return null
}

function ProtectedRoute({ children, allowedRoles }) {
  const token = getToken()
  const role = getUserRole()

  if (!token || !role) {
    return <Navigate to="/login" replace />
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/" replace />
  }

  return children
}

const ADMIN_HR = ['Admin', 'HR']
const ALL_ROLES = ['Admin', 'HR', 'Employee']

function PageFallback() {
  return (
    <div className="min-h-screen bg-[#f5f6f8] flex items-center justify-center p-6 text-sm text-slate-600">
      Loading workspace...
    </div>
  )
}

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
      <RouteObserver />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<Terms />} />

          <Route
            path="/"
            element={
              <ProtectedRoute allowedRoles={ALL_ROLES}>
                <Dashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/profile"
            element={
              <ProtectedRoute allowedRoles={ALL_ROLES}>
                <Profile />
              </ProtectedRoute>
            }
          />

          <Route
            path="/employees"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Employees />
              </ProtectedRoute>
            }
          />

          <Route
            path="/departments"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Departments />
              </ProtectedRoute>
            }
          />

          <Route
            path="/positions"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Positions />
              </ProtectedRoute>
            }
          />

          <Route
            path="/branches"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Branches />
              </ProtectedRoute>
            }
          />

          <Route
            path="/payroll"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Payroll />
              </ProtectedRoute>
            }
          />

          <Route
            path="/attendance"
            element={
              <ProtectedRoute allowedRoles={ALL_ROLES}>
                <Attendance key="logs" initialTab="logs" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/attendance/timetables"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Attendance key="timetables" initialTab="timetables" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/attendance/shifts"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Attendance key="shifts" initialTab="shifts" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/attendance/assign-schedule"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Attendance key="assign" initialTab="assign" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/attendance/manual-punch"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Attendance key="manual" initialTab="manual" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/attendance/rules"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Attendance key="rules" initialTab="rules" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/devices"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Devices />
              </ProtectedRoute>
            }
          />

          <Route
            path="/leaves"
            element={
              <ProtectedRoute allowedRoles={ALL_ROLES}>
                <LeaveManagement />
              </ProtectedRoute>
            }
          />

          <Route
            path="/recruitments"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Recruitment />
              </ProtectedRoute>
            }
          />

          <Route
            path="/training"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Training />
              </ProtectedRoute>
            }
          />

          <Route
            path="/performance"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Performance />
              </ProtectedRoute>
            }
          />

          <Route
            path="/users"
            element={
              <ProtectedRoute allowedRoles={ADMIN_HR}>
                <Users />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <CookieConsent />
      </BrowserRouter>
    </ErrorBoundary>
  )
}

export default App
