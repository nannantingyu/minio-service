export interface User {
  username: string
}

export interface AuthTokens {
  token: string
  expiresAt: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse extends AuthTokens {}

export interface ObjectDTO {
  key: string
  size: number
  lastModified: string
  etag: string
  isDir: boolean
}

export interface ListObjectsResponse {
  objects: ObjectDTO[]
  commonPrefixes: string[]
}

export interface UploadProgress {
  loaded: number
  total: number
  percentage: number
}

export interface MultipartUploadInitResponse {
  uploadId: string
  partSize: number
}

export interface UploadPartResponse {
  etag: string
  partNumber: number
}
