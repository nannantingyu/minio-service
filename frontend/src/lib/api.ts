import axios from 'axios'
import { LoginRequest, LoginResponse } from '../types'

const API_BASE_URL = '/api'

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor for adding auth token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Response interceptor for handling errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

// Auth APIs
export const authApi = {
  login: (data: LoginRequest) =>
    api.post<LoginResponse>('/auth/login', data),
  getMe: () => api.get<{ username: string }>('/auth/me'),
}

// File APIs
export const fileApi = {
  listObjects: (bucket: string, params?: { prefix?: string; recursive?: boolean }) =>
    api.get(`/buckets/${bucket}/objects`, { params }),
  uploadObject: (bucket: string, key: string, file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('key', key)
    return api.post(`/buckets/${bucket}/objects`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  downloadObject: (bucket: string, key: string) =>
    api.get(`/buckets/${bucket}/objects/download`, {
      params: { key },
      responseType: 'blob',
    }),
  deleteObjects: (bucket: string, keys: string[]) =>
    api.delete(`/buckets/${bucket}/objects`, { data: { keys } }),
}

// Multipart upload APIs
export const multipartApi = {
  init: (bucket: string, key: string, contentType: string, size: number) =>
    api.post(`/buckets/${bucket}/objects/multipart/init`, {
      key,
      contentType,
      size,
    }),
  uploadPart: (
    bucket: string,
    key: string,
    uploadId: string,
    partNumber: number,
    data: Blob
  ) =>
    api.post(`/buckets/${bucket}/objects/multipart/upload`, data, {
      params: { uploadId, partNumber, key },
      headers: { 'Content-Type': 'application/octet-stream' },
    }),
  complete: (bucket: string, key: string, uploadId: string, parts: Array<{ partNumber: number; etag: string }>) =>
    api.post(`/buckets/${bucket}/objects/multipart/complete`, {
      key,
      uploadId,
      parts,
    }),
}
