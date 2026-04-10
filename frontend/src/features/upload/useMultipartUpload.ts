import { useState, useCallback } from 'react'
import { multipartApi } from '../../lib/api'
import { PART_SIZE, calculatePartCount } from './utils'

export interface UploadTask {
  file: File
  bucket: string
  key: string
  status: 'pending' | 'uploading' | 'completed' | 'error'
  progress: number
  error?: string
  uploadId?: string
  parts: Array<{ partNumber: number; etag: string }>
  uploadedSize: number
}

export function useMultipartUpload() {
  const [tasks, setTasks] = useState<Map<string, UploadTask>>(new Map())
  const [isUploading, setIsUploading] = useState(false)

  const createTask = useCallback((file: File, bucket: string, key: string): string => {
    const id = `${bucket}/${key}-${Date.now()}`
    const task: UploadTask = {
      file,
      bucket,
      key,
      status: 'pending',
      progress: 0,
      parts: [],
      uploadedSize: 0,
    }
    setTasks((prev) => new Map(prev).set(id, task))
    return id
  }, [])

  const updateTask = useCallback((id: string, updates: Partial<UploadTask>) => {
    setTasks((prev) => {
      const newTasks = new Map(prev)
      const task = newTasks.get(id)
      if (task) {
        newTasks.set(id, { ...task, ...updates })
      }
      return newTasks
    })
  }, [])

  const uploadFile = useCallback(async (taskId: string) => {
    const task = tasks.get(taskId)
    if (!task) return

    try {
      updateTask(taskId, { status: 'uploading' })
      setIsUploading(true)

      if (task.file.size > PART_SIZE) {
        // Multipart upload
        const initRes = await multipartApi.init(
          task.bucket,
          task.key,
          task.file.type,
          task.file.size
        )
        const { uploadId, partSize } = initRes.data

        updateTask(taskId, { uploadId })

        const partCount = calculatePartCount(task.file.size, partSize)
        const parts: Array<{ partNumber: number; etag: string }> = []

        for (let i = 0; i < partCount; i++) {
          const start = i * partSize
          const end = Math.min(start + partSize, task.file.size)
          const part = task.file.slice(start, end)

          const uploadRes = await multipartApi.uploadPart(
            task.bucket,
            task.key,
            uploadId,
            i + 1,
            part
          )

          parts.push({
            partNumber: i + 1,
            etag: uploadRes.data.etag,
          })

          const uploadedSize = end
          updateTask(taskId, {
            parts,
            uploadedSize,
            progress: Math.round((uploadedSize / task.file.size) * 100),
          })
        }

        await multipartApi.complete(task.bucket, task.key, uploadId, parts)
        updateTask(taskId, { status: 'completed', progress: 100 })
      } else {
        // Simple upload - handled by parent component
        updateTask(taskId, { status: 'completed', progress: 100 })
      }
    } catch (error: any) {
      updateTask(taskId, {
        status: 'error',
        error: error.message || 'Upload failed',
      })
    } finally {
      setIsUploading(false)
    }
  }, [tasks, updateTask])

  const removeTask = useCallback((id: string) => {
    setTasks((prev) => {
      const newTasks = new Map(prev)
      newTasks.delete(id)
      return newTasks
    })
  }, [])

  const clearCompleted = useCallback(() => {
    setTasks((prev) => {
      const newTasks = new Map(prev)
      for (const [id, task] of newTasks.entries()) {
        if (task.status === 'completed' || task.status === 'error') {
          newTasks.delete(id)
        }
      }
      return newTasks
    })
  }, [])

  return {
    tasks: Array.from(tasks.values()),
    isUploading,
    createTask,
    uploadFile,
    removeTask,
    clearCompleted,
  }
}
