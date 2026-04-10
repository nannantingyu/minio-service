import React, { useState, useRef, useCallback, useEffect } from 'react'
import { Button } from '../Button/Button'
import { Modal } from '../Modal/Modal'
import { useFileStore } from '../../stores/fileStore'
import { useMultipartUpload } from '../../features/upload/useMultipartUpload'
import { formatUploadProgress, getFileIcon, shouldUseMultipart } from '../../features/upload/utils'

interface FileUploaderProps {
  bucket: string
  isOpen: boolean
  onClose: () => void
}

export function FileUploader({ bucket, isOpen, onClose }: FileUploaderProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [currentPath, setCurrentPath] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { uploadFile: storeUploadFile } = useFileStore()
  const { tasks, isUploading, createTask, uploadFile: uploadTask, removeTask, clearCompleted } = useMultipartUpload()

  const handleFiles = useCallback((files: FileList | null) => {
    if (!files || !bucket) return

    files.forEach((file) => {
      const key = currentPath ? `${currentPath}${file.name}` : file.name
      const taskId = createTask(file, bucket, key)
      uploadTask(taskId)
    })
  }, [bucket, currentPath, createTask, uploadTask])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    handleFiles(e.dataTransfer.files)
  }, [handleFiles])

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [handleFiles])

  const handleSelectFolder = () => {
    // Simple folder navigation - in real app would use a folder picker
    const folder = prompt('输入文件夹路径（留空表示根目录）:')
    if (folder !== null) {
      setCurrentPath(folder.trim() ? folder.trim() + '/' : '')
    }
  }

  const handleClose = () => {
    clearCompleted()
    onClose()
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="上传文件"
      footer={
        <>
          <Button variant="secondary" onClick={handleClose}>
            关闭
          </Button>
          {tasks.some(t => t.status === 'completed' || t.status === 'error') && (
            <Button variant="ghost" onClick={clearCompleted}>
              清除已完成
            </Button>
          )}
        </>
      }
    >
      {/* Folder selector */}
      <div className="mb-4 flex items-center gap-2">
        <span className="text-sm text-gray-600">上传到:</span>
        <span className="text-sm font-medium text-gray-900 flex-1 truncate">
          {currentPath || '根目录'}
        </span>
        <Button variant="ghost" size="sm" onClick={handleSelectFolder}>
          更改
        </Button>
      </div>

      {/* Drop zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`
          border-2 border-dashed rounded-xl p-8 text-center transition-colors
          ${isDragging
            ? 'border-primary-500 bg-primary-50'
            : 'border-gray-300 hover:border-primary-400 hover:bg-gray-50'
          }
        `}
      >
        <svg className="w-12 h-12 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
        </svg>
        <p className="text-gray-600 mb-2">拖拽文件到此处，或点击选择文件</p>
        <p className="text-sm text-gray-400">支持大文件分片上传</p>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileInput}
          className="hidden"
        />
        <Button
          onClick={() => fileInputRef.current?.click()}
          className="mt-4"
          disabled={isUploading}
        >
          选择文件
        </Button>
      </div>

      {/* Upload list */}
      {tasks.length > 0 && (
        <div className="mt-4 space-y-2 max-h-64 overflow-y-auto">
          {tasks.map((task) => {
            const progress = formatUploadProgress(task.uploadedSize, task.file.size)
            const isComplete = task.status === 'completed'
            const isError = task.status === 'error'
            const isUploading = task.status === 'uploading'

            return (
              <div
                key={task.key}
                className={`
                  p-3 rounded-lg border transition-colors
                  ${isComplete ? 'bg-green-50 border-green-200' :
                    isError ? 'bg-red-50 border-red-200' :
                    'bg-white border-gray-200'}
                `}
              >
                <div className="flex items-center gap-3">
                  <span className="text-xl">{getFileIcon(task.key)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {task.key.split('/').pop()}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            isError ? 'bg-red-500' : isComplete ? 'bg-green-500' : 'bg-primary-500'
                          }`}
                          style={{ width: `${progress.percentage}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-500 w-12 text-right">
                        {progress.percentage}%
                      </span>
                    </div>
                    {isError && (
                      <p className="text-xs text-red-600 mt-1">{task.error}</p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeTask(task.key)}
                    disabled={isUploading}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
