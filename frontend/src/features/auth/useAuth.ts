import { useAuthStore } from '../../stores/authStore'
import { useNavigate } from 'react-router-dom'

export function useAuth() {
  const { user, isAuthenticated, isLoading, error, login, logout, checkAuth, clearError } = useAuthStore()
  const navigate = useNavigate()

  const handleLogin = async (username: string, password: string) => {
    try {
      await login({ username, password })
      navigate('/')
    } catch {
      // Error is handled by store
    }
  }

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return {
    user,
    isAuthenticated,
    isLoading,
    error,
    login: handleLogin,
    logout: handleLogout,
    checkAuth,
    clearError,
  }
}
