import { create } from 'zustand'
import { authApi } from '../lib/api'
import { User, LoginRequest } from '../types'

interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null
  login: (credentials: LoginRequest) => Promise<void>
  logout: () => void
  checkAuth: () => Promise<void>
  clearError: () => void
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: localStorage.getItem('auth_token'),
  isAuthenticated: !!localStorage.getItem('auth_token'),
  isLoading: false,
  error: null,

  login: async (credentials: LoginRequest) => {
    set({ isLoading: true, error: null })
    try {
      const response = await authApi.login(credentials)
      const { token } = response.data
      localStorage.setItem('auth_token', token)
      set({ token, isAuthenticated: true, isLoading: false })
      await get().checkAuth()
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.error || 'Login failed',
      })
      throw error
    }
  },

  logout: () => {
    localStorage.removeItem('auth_token')
    set({ user: null, token: null, isAuthenticated: false })
  },

  checkAuth: async () => {
    const token = get().token
    if (!token) return

    try {
      const response = await authApi.getMe()
      set({ user: { username: response.data.username } })
    } catch {
      get().logout()
    }
  },

  clearError: () => set({ error: null }),
}))
