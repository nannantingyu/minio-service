import { create } from 'zustand'
import { fileApi, multipartApi } from '../lib/api'
import { ObjectDTO, ListObjectsResponse, UploadProgress } from '../types'

interface FileState {
  currentBucket: string | null
  currentPath: string
  objects: ObjectDTO[]
  commonPrefixes: string[]
  isLoading: boolean
  error: string | null
  uploadProgress: UploadProgress | null
  setCurrentBucket: (bucket: string | null) => void
  setCurrentPath: (path: string) => void
  loadObjects: (bucket: string, prefix?: string) => Promise<ListObjectsResponse>
  uploadFile: (bucket: string, key: string, file: File, useMultipart?: boolean) => Promise<void>
  deleteObjects: (bucket: string, keys: string[]) => Promise<void>
  clearError: () => void
}

const PART_SIZE = 5 * 1024 * 1024 // 5MB

export const useFileStore = create<FileState>((set) => ({
  currentBucket: null,
  currentPath: '',
  objects: [],
  commonPrefixes: [],
  isLoading: false,
  error: null,
  uploadProgress: null,

  setCurrentBucket: (bucket: string | null) => set({ currentBucket: bucket }),

  setCurrentPath: (path: string) => set({ currentPath: path }),

  loadObjects: async (bucket: string, prefix = '') => {
    set({ isLoading: true, error: null })
    try {
      const response = await fileApi.listObjects(bucket, { prefix })
      set({
        objects: response.data.objects,
        commonPrefixes: response.data.commonPrefixes,
        isLoading: false,
      })
      return response.data
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.error || 'Failed to load objects',
      })
      throw error
    }
  },

  uploadFile: async (bucket: string, key: string, file: File, useMultipart = false) => {
    set({ error: null })

    if (useMultipart || file.size > PART_SIZE) {
      // Multipart upload
      const initRes = await multipartApi.init(bucket, key, file.type, file.size)
      const { uploadId, partSize } = initRes.data

      const parts: Array<{ partNumber: number; etag: string }> = []
      const partCount = Math.ceil(file.size / partSize)

      for (let i = 0; i < partCount; i++) {
        const start = i * partSize
        const end = Math.min(start + partSize, file.size)
        const part = file.slice(start, end)

        const uploadRes = await multipartApi.uploadPart(
          bucket,
          key,
          uploadId,
          i + 1,
          part
        )

        parts.push({
          partNumber: i + 1,
          etag: uploadRes.data.etag,
        })

        set({
          uploadProgress: {
            loaded: end,
            total: file.size,
            percentage: Math.round((end / file.size) * 100),
          },
        })
      }

      await multipartApi.complete(bucket, key, uploadId, parts)
    } else {
      // Simple upload
      await fileApi.uploadObject(bucket, key, file)
    }

    set({ uploadProgress: null })
  },

  deleteObjects: async (bucket: string, keys: string[]) => {
    set({ isLoading: true, error: null })
    try {
      await fileApi.deleteObjects(bucket, keys)
      // Remove deleted objects from state
      set((state) => ({
        objects: state.objects.filter((obj) => !keys.includes(obj.key)),
        isLoading: false,
      }))
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.error || 'Failed to delete objects',
      })
      throw error
    }
  },

  clearError: () => set({ error: null }),
}))
