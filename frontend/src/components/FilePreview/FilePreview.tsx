import { useState, useEffect, useCallback, useRef } from 'react'
import { Modal } from '../Modal/Modal'
import { Button } from '../Button/Button'
import { fileApi } from '../../lib/api'
import { getFileIcon } from '../../features/upload/utils'
import { PointCloudViewer } from '../PointCloudViewer/PointCloudViewer'

interface FilePreviewProps {
  bucket: string
  fileKey: string
  isOpen: boolean
  onClose: () => void
  // 当前目录下的所有文件列表，用于上下切换
  currentFiles?: string[]
}

export function FilePreview({ bucket, fileKey, isOpen, onClose, currentFiles = [] }: FilePreviewProps) {
  const [error, setError] = useState<string | null>(null)
  const [contentType, setContentType] = useState<'image' | 'text' | 'json' | 'video' | 'pointcloud' | 'unsupported' | null>(null)
  const [imageContent, setImageContent] = useState<string | null>(null)
  const [textContent, setTextColorContent] = useState<string | null>(null)
  const [videoContent, setVideoContent] = useState<string | null>(null)
  const [pcdContent, setPcdContent] = useState<string | null>(null)
  const [showUrlModal, setShowUrlModal] = useState(false)
  const [presignedUrl, setPresignedUrl] = useState('')
  const [urlExpiry, setUrlExpiry] = useState(3600) // 默认 1 小时
  const [urlCopied, setUrlCopied] = useState(false)
  const [currentFileName, setCurrentFileName] = useState<string>('')
  const [pcdFullscreen, setPcdFullscreen] = useState(false)

  // 当前文件在列表中的索引（已废弃，使用 currentFileKeyRef 代替）
  // const currentIndex = currentFiles.indexOf(fileKey)
  // const hasPrev = currentIndex > 0
  // const hasNext = currentIndex >= 0 && currentIndex < currentFiles.length - 1

  // 使用单个 ref 跟踪当前文件 key，避免状态更新异步问题
  const currentFileKeyRef = useRef<string>(fileKey)
  // 同步初始 fileKey 到 ref
  useEffect(() => {
    currentFileKeyRef.current = fileKey
  }, [fileKey])

  // 跟踪 Modal 是否已打开过，只在刚打开时加载初始文件
  const hasOpenedRef = useRef(false)
  const prevOpenRef = useRef(false)

  useEffect(() => {
    // 检测 Modal 从关闭到打开的瞬间
    if (isOpen && !prevOpenRef.current) {
      hasOpenedRef.current = true
    }
    prevOpenRef.current = isOpen
  }, [isOpen])

  // 切换文件的核心函数
  const loadFileFor = useCallback(async (newFileKey: string) => {
    console.log('[FilePreview] loadFileFor called with:', newFileKey)
    // 切换文件时不清空 error，不设置 loading，避免闪烁
    setError(null)
    // 立即更新 ref
    currentFileKeyRef.current = newFileKey
    // 更新当前文件名，触发重新渲染
    setCurrentFileName(newFileKey.split('/').pop() || newFileKey)

    try {
      const ext = newFileKey.split('.').pop()?.toLowerCase() || ''
      const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg']
      const textExts = ['txt', 'md', 'log', 'csv', 'html']
      const jsonExts = ['json', 'xml', 'yaml', 'yml']
      const videoExts = ['mp4', 'webm', 'ogg', 'mov', 'avi', 'wmv', 'flv', 'mkv']
      const pcdExts = ['pcd']
      console.log('[FilePreview] file extension:', ext)

      if (imageExts.includes(ext)) {
        console.log('[FilePreview] loading image:', newFileKey)
        const response = await fileApi.downloadObject(bucket, newFileKey)
        console.log('[FilePreview] image response received:', response.data)
        const blob = new Blob([response.data], { type: response.headers['content-type'] })
        const imageUrl = URL.createObjectURL(blob)
        console.log('[FilePreview] created blob URL:', imageUrl)
        // 先释放旧的 object URL
        setImageContent((prev) => {
          console.log('[FilePreview] prev imageContent:', prev)
          if (prev && prev !== imageUrl) URL.revokeObjectURL(prev)
          return imageUrl
        })
        setContentType('image')
        // 不设置 setLoading(false)，避免闪烁
        console.log('[FilePreview] image loaded successfully')
      } else if (textExts.includes(ext)) {
        console.log('[FilePreview] loading text:', newFileKey)
        const response = await fileApi.downloadObject(bucket, newFileKey)
        const text = await response.data.text()
        console.log('[FilePreview] text content:', text.substring(0, 50) + '...')
        setTextColorContent(text)
        setContentType('text')
      } else if (jsonExts.includes(ext)) {
        console.log('[FilePreview] loading json:', newFileKey)
        const response = await fileApi.downloadObject(bucket, newFileKey)
        const rawText = await response.data.text()
        try {
          // 尝试格式化 JSON
          const jsonObj = JSON.parse(rawText)
          const formattedJson = JSON.stringify(jsonObj, null, 2)
          setTextColorContent(formattedJson)
        } catch {
          // JSON 解析失败，显示原始内容
          setTextColorContent(rawText)
        }
        setContentType('json')
      } else if (videoExts.includes(ext)) {
        console.log('[FilePreview] loading video:', newFileKey)
        const response = await fileApi.downloadObject(bucket, newFileKey)
        console.log('[FilePreview] video response received:', response.data)
        const blob = new Blob([response.data], { type: response.headers['content-type'] })
        const videoUrl = URL.createObjectURL(blob)
        console.log('[FilePreview] created video blob URL:', videoUrl)
        // 先释放旧的 video URL
        setVideoContent((prev) => {
          console.log('[FilePreview] prev videoContent:', prev)
          if (prev && prev !== videoUrl) URL.revokeObjectURL(prev)
          return videoUrl
        })
        setContentType('video')
        console.log('[FilePreview] video loaded successfully')
      } else if (pcdExts.includes(ext)) {
        console.log('[FilePreview] loading point cloud:', newFileKey)
        // 获取预签名 URL 用于 Three.js 加载
        const response = await fileApi.getPresignedUrl(bucket, newFileKey, 3600)
        const pcdUrl = response.data.url
        console.log('[FilePreview] created PCD URL:', pcdUrl)
        setPcdContent(pcdUrl)
        setContentType('pointcloud')
        console.log('[FilePreview] point cloud loaded successfully')
      } else {
        console.log('[FilePreview] unsupported file type:', ext)
        setContentType('unsupported')
      }
    } catch (err: any) {
      console.error('[FilePreview] loadFileFor error:', err)
      setError(err.response?.data?.error || 'Failed to load file')
    }
  }, [bucket])

  // 切换到上一个/下一个文件（使用 ref 计算当前索引）
  const handlePrev = useCallback(() => {
    const idx = currentFiles.indexOf(currentFileKeyRef.current)
    const hasPrev = idx > 0
    console.log('[FilePreview] handlePrev called, hasPrev:', hasPrev, 'idx:', idx, 'currentFileKeyRef:', currentFileKeyRef.current)
    if (hasPrev) {
      const prevFile = currentFiles[idx - 1]
      console.log('[FilePreview] switching to prev file:', prevFile)
      loadFileFor(prevFile)
    }
  }, [currentFiles, loadFileFor])

  const handleNext = useCallback(() => {
    const idx = currentFiles.indexOf(currentFileKeyRef.current)
    const hasNext = idx >= 0 && idx < currentFiles.length - 1
    console.log('[FilePreview] handleNext called, hasNext:', hasNext, 'idx:', idx, 'currentFileKeyRef:', currentFileKeyRef.current)
    if (hasNext) {
      const nextFile = currentFiles[idx + 1]
      console.log('[FilePreview] switching to next file:', nextFile)
      loadFileFor(nextFile)
    }
  }, [currentFiles, loadFileFor])
  // 键盘事件监听：支持方向键切换文件
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      // 忽略输入框中的按键事件
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return
      }

      const idx = currentFiles.indexOf(currentFileKeyRef.current)
      const hasPrev = idx > 0
      const hasNext = idx >= 0 && idx < currentFiles.length - 1

      if (e.key === 'ArrowLeft' && hasPrev) {
        e.preventDefault()
        handlePrev()
      } else if (e.key === 'ArrowRight' && hasNext) {
        e.preventDefault()
        handleNext()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, currentFiles, handlePrev, handleNext, onClose])

  // 初次打开时加载文件（只在 Modal 从关闭到打开时执行一次）
  useEffect(() => {
    if (hasOpenedRef.current) {
      console.log('[FilePreview] initial load for:', fileKey)
      // 设置初始文件名
      setCurrentFileName(fileKey.split('/').pop() || fileKey)
      loadFileFor(fileKey)
      // 重置标记，避免重复加载
      hasOpenedRef.current = false
    }
  }, [isOpen]) // 每次 isOpen 变化时检查

  // 使用 ref 计算当前索引，用于渲染
  const renderIndex = currentFiles.indexOf(currentFileKeyRef.current)
  const renderHasPrev = renderIndex > 0
  const renderHasNext = renderIndex >= 0 && renderIndex < currentFiles.length - 1

  // 只在 Modal 关闭时清理 blob URL
  useEffect(() => {
    return () => {
      if (imageContent) {
        console.log('[FilePreview] cleaning up image URL:', imageContent)
        URL.revokeObjectURL(imageContent)
      }
      if (videoContent) {
        console.log('[FilePreview] cleaning up video URL:', videoContent)
        URL.revokeObjectURL(videoContent)
      }
      // PCD URL 不需要清理，Three.js 会自己管理
      if (pcdContent) {
        console.log('[FilePreview] cleaning up PCD URL:', pcdContent)
        setPcdContent(null)
      }
    }
  }, []) // 空依赖数组，只在组件卸载时清理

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

  const handleGetUrl = async () => {
    try {
      const response = await fileApi.getPresignedUrl(bucket, fileKey, urlExpiry)
      setPresignedUrl(response.data.url)
      setShowUrlModal(true)
      setUrlCopied(false)
    } catch (err: any) {
      console.error('Get URL failed:', err)
      alert('获取地址失败：' + (err.response?.data?.error || '未知错误'))
    }
  }

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(presignedUrl)
      setUrlCopied(true)
      setTimeout(() => setUrlCopied(false), 2000)
    } catch (err) {
      console.error('Copy failed:', err)
    }
  }

  return (
    <>
    {/* 点云全屏模式 - 独立于 Modal 的全屏渲染 */}
    {contentType === 'pointcloud' && pcdFullscreen && pcdContent && (
      <div className="fixed inset-0 z-[100] bg-black">
        <PointCloudViewer
          pcdUrl={pcdContent}
          isFullscreen={true}
          onFullscreenChange={(isFull) => {
            setPcdFullscreen(isFull)
            if (!isFull) {
              // 退出全屏时关闭 Modal
              onClose()
            }
          }}
        />
      </div>
    )}

    {/* 普通预览 Modal - 点云全屏时不渲染 */}
    {!pcdFullscreen && (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-4">
          <div className="truncate flex-1" title={currentFileName}>
            {currentFileName}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handlePrev}
              disabled={!renderHasPrev}
              className={`p-2 rounded-lg transition-colors ${
                renderHasPrev
                  ? 'hover:bg-gray-100 text-gray-700'
                  : 'text-gray-300 cursor-not-allowed'
              }`}
              title="上一个文件"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              onClick={handleNext}
              disabled={!renderHasNext}
              className={`p-2 rounded-lg transition-colors ${
                renderHasNext
                  ? 'hover:bg-gray-100 text-gray-700'
                  : 'text-gray-300 cursor-not-allowed'
              }`}
              title="下一个文件"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>
      }
      footer={
        <div className="flex justify-between items-center">
          <div className="text-sm text-gray-500">
            {renderIndex >= 0 ? `${renderIndex + 1} / ${currentFiles.length}` : ''}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={handlePrev} disabled={!renderHasPrev}>
              <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              上一个
            </Button>
            <Button variant="secondary" onClick={onClose}>
              关闭
            </Button>
            <Button variant="secondary" onClick={handleNext} disabled={!renderHasNext}>
              下一个
              <svg className="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Button>
            <Button variant="primary" onClick={handleGetUrl} className="inline-flex items-center">
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
              获取地址
            </Button>
            <Button variant="primary" onClick={handleDownload} className="inline-flex items-center">
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              下载
            </Button>
          </div>
        </div>
      }
    >
      <div className="max-h-[60vh] overflow-y-auto">
        {error && (
          <div className="text-center py-12">
            <svg className="w-16 h-16 mx-auto text-red-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-red-600">{error}</p>
            <Button onClick={() => loadFileFor(currentFileKeyRef.current)} className="mt-4">
              重试
            </Button>
          </div>
        )}

        {contentType === 'image' && imageContent && (
          <div className="text-center">
            <img
              src={imageContent}
              alt={currentFileName}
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

        {contentType === 'json' && textContent && (
          <div className="bg-gray-50 rounded-lg p-4">
            <pre className="whitespace-pre break-words text-sm font-mono text-gray-800 overflow-x-auto">
              <code>{textContent}</code>
            </pre>
          </div>
        )}

        {contentType === 'video' && videoContent && (
          <div className="bg-black rounded-lg overflow-hidden">
            <video
              src={videoContent}
              className="w-full max-h-[60vh]"
              controls
              autoPlay
              loop
            >
              您的浏览器不支持视频播放
            </video>
          </div>
        )}

        {contentType === 'pointcloud' && pcdContent && !pcdFullscreen && (
          <div className="bg-black rounded-lg overflow-hidden" style={{ height: '60vh' }}>
            <PointCloudViewer
              pcdUrl={pcdContent}
              isFullscreen={false}
              onFullscreenChange={setPcdFullscreen}
            />
          </div>
        )}

        {contentType === 'unsupported' && (
          <div className="text-center py-12">
            <div className="text-6xl mb-4">{getFileIcon(currentFileName)}</div>
            <p className="text-gray-600 mb-4">此文件格式不支持在线预览</p>
            <p className="text-sm text-gray-400">请下载后使用本地应用打开</p>
          </div>
        )}
      </div>
    </Modal>
    )}

    {/* 获取地址 Modal */}
    <Modal
      isOpen={showUrlModal}
      onClose={() => setShowUrlModal(false)}
      title="获取文件地址"
      footer={
        <>
          <Button variant="secondary" onClick={() => setShowUrlModal(false)}>
            关闭
          </Button>
          <Button onClick={handleCopyUrl}>
            {urlCopied ? (
              <>
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                已复制
              </>
            ) : (
              <>
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-7M16 17l5-5m0 0l-5-5m5 5H12" />
                </svg>
                复制
              </>
            )}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            有效期
          </label>
          <select
            value={urlExpiry}
            onChange={(e) => setUrlExpiry(Number(e.target.value))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
            disabled={urlCopied}
          >
            <option value={300}>5 分钟</option>
            <option value={1800}>30 分钟</option>
            <option value={3600}>1 小时</option>
            <option value={86400}>24 小时</option>
            <option value={604800}>7 天</option>
          </select>
        </div>

        {presignedUrl && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              文件地址
            </label>
            <textarea
              value={presignedUrl}
              readOnly
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm font-mono break-all bg-gray-50"
            />
            <p className="mt-1 text-xs text-gray-500">
              此链接包含访问权限，有效期为所选时间，请及时使用
            </p>
          </div>
        )}
      </div>
    </Modal>
  </>
  )
}
