import axios from 'axios'
import { getToken } from '../utils/auth'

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

  return config
})

// Get all users
export const getUsers = async () => {
  const response = await api.get('/users/')
  return response.data
}

// Create user account (Admin/HR)
export const createUserAccount = async (payload) => {
  const response = await api.post('/users/', payload)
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
