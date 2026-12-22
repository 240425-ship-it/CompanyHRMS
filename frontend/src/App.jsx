
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'

import Login from './pages/Login'
import Employees from './pages/Employees'
import Departments from './pages/Departments'
import Payroll from './pages/Payroll'
import Attendance from './pages/Attendance'
import LeaveManagement from './pages/LeaveManagement'
import Recruitment from './pages/Recruitment'
import Training from './pages/Training'
import Performance from './pages/Performance'
import Users from './pages/Users'
import Profile from './pages/Profile'
import Dashboard from './Dashboard'

// Read the role from the login token
function getUserRole() {
  const token = localStorage.getItem('access_token')

  if (!token) return null

  try {
    const payload = token.split('.')[1]
    const decoded = JSON.parse(
      atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    )

    return decoded.role || null
  } catch {
    return null
  }
}

// Protect pages according to user role
function ProtectedRoute({ children, allowedRoles }) {
  const token = localStorage.getItem('access_token')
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

function App() {
  return (
    <BrowserRouter>
      <Routes>

        <Route path="/login" element={<Login />} />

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
              <Attendance />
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

        <Route path="*" element={<Navigate to="/" replace />} />

      </Routes>
    </BrowserRouter>
  )
}

export default App
