import React, { useState, useEffect } from 'react'
import { Modal } from '../Modal/Modal'
import { Button } from '../Button/Button'
import { fileApi } from '../../lib/api'
import { getFileIcon } from '../../features/upload/utils'

interface FilePreviewProps {
  bucket: string
  fileKey: string
  isOpen: boolean
  onClose: () => void
}

export function FilePreview({ bucket, fileKey, isOpen, onClose }: FilePreviewProps) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [contentType, setContentType] = useState<'image' | 'text' | 'unsupported' | null>(null)
  const [imageContent, setImageContent] = useState<string | null>(null)
  const [textContent, setTextColorContent] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen && fileKey) {
      loadFile()
    }
    return () => {
      setImageContent(null)
      setTextColorContent(null)
      setContentType(null)
      setError(null)
      setLoading(true)
    }
  }, [isOpen, fileKey, bucket])

  const loadFile = async () => {
    setLoading(true)
    setError(null)

    try {
      // Determine file type by extension
      const ext = fileKey.split('.').pop()?.toLowerCase() || ''

      const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg']
      const textExts = ['txt', 'md', 'json', 'xml', 'yaml', 'yml', 'log', 'csv', 'html', 'js', 'ts', 'css']

      if (imageExts.includes(ext)) {
        setContentType('image')
        // For images, get the URL directly
        const imageUrl = `/api/buckets/${bucket}/objects/download?key=${encodeURIComponent(fileKey)}`
        setImageContent(imageUrl)
        setLoading(false)
      } else if (textExts.includes(ext)) {
        setContentType('text')
        const response = await fileApi.downloadObject(bucket, fileKey)
        const text = await response.data.text()
        setTextColorContent(text)
        setLoading(false)
      } else {
        setContentType('unsupported')
        setLoading(false)
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load file')
      setLoading(false)
    }
  }

  const handleDownload = async () => {
    try {
      const response = await fileApi.downloadObject(bucket, fileKey)
      const blob = new Blob([response.data])
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileKey.split('/').pop() || 'download'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Download failed:', err)
    }
  }

  const fileName = fileKey.split('/').pop() || fileKey

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={fileName}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            关闭
          </Button>
          <Button onClick={handleDownload}>
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            下载
          </Button>
        </>
      }
    >
      <div className="max-h-[60vh] overflow-y-auto">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <svg className="animate-spin h-8 w-8 text-primary-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span className="ml-3 text-gray-600">加载中...</span>
          </div>
        )}

        {error && (
          <div className="text-center py-12">
            <svg className="w-16 h-16 mx-auto text-red-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-red-600">{error}</p>
            <Button onClick={loadFile} className="mt-4">
              重试
            </Button>
          </div>
        )}

        {contentType === 'image' && imageContent && (
          <div className="text-center">
            <img
              src={imageContent}
              alt={fileName}
              className="max-w-full h-auto rounded-lg shadow-lg"
              loading="lazy"
            />
          </div>
        )}

        {contentType === 'text' && textContent && (
          <div className="bg-gray-50 rounded-lg p-4">
            <pre className="whitespace-pre-wrap break-words text-sm font-mono text-gray-800">
              {textContent}
            </pre>
          </div>
        )}

        {contentType === 'unsupported' && (
          <div className="text-center py-12">
            <div className="text-6xl mb-4">{getFileIcon(fileName)}</div>
            <p className="text-gray-600 mb-4">此文件格式不支持在线预览</p>
            <p className="text-sm text-gray-400">请下载后使用本地应用打开</p>
          </div>
        )}
      </div>
    </Modal>
  )
}
