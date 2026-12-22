import axios from 'axios'
import { mockAxiosAdapter, resetMockDatabase } from './mockBackend'
import { getToken } from '../utils/auth'

const MODE_STORAGE_KEY = 'companyhrms_api_mode'

export function isMockModeEnabled() {
  const override = localStorage.getItem(MODE_STORAGE_KEY)
  if (override === 'live') return false
  if (override === 'mock') return true
  return import.meta.env.VITE_USE_MOCK !== 'false'
}

export function setApiMode(mode) {
  localStorage.setItem(MODE_STORAGE_KEY, mode === 'live' ? 'live' : 'mock')
}

export function resetDemoData() {
  return resetMockDatabase()
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000',
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = getToken()

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  if (isMockModeEnabled()) {
    config.adapter = mockAxiosAdapter
  }

  return config
})

// Get all users
export const getUsers = async () => {
  const response = await api.get('/users/')
  return response.data
}

// Update user role
export const updateUserRole = async (userId, role) => {
  const response = await api.patch(`/users/${userId}/role`, {
    role,
  })
  return response.data
}

// Activate or deactivate user
export const updateUserStatus = async (userId, isActive) => {
  const response = await api.patch(`/users/${userId}/status`, {
    is_active: isActive,
  })
  return response.data
}

export default api
