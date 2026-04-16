import { useState, useRef, useEffect } from 'react'
import { useFileStore } from '../../stores/fileStore'
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll'
import { Button } from '../Button/Button'
import styles from './FileList.module.css'

interface FileListProps {
  prefix?: string
  onPreview: (key: string) => void
  selectedFiles?: string[]
  onSelectedFilesChange?: (keys: string[]) => void
  onDownload?: (keys: string[]) => void
  onDelete?: (keys: string[]) => void
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

function formatDate(dateString: string): string {
  const date = new Date(dateString)
  return date.toLocaleString('zh-CN')
}

export function FileList({ prefix = '', onPreview, selectedFiles = [], onSelectedFilesChange, onDownload, onDelete }: FileListProps) {
  const {
    objects,
    commonPrefixes,
    isLoading,
    error,
    hasMore,
    nextStartAfter,
    loadObjects,
    currentBucket,
  } = useFileStore()

  const [localSelectedKeys, setLocalSelectedKeys] = useState<string[]>([])
  const listRef = useRef<HTMLDivElement>(null)

  // 使用外部传入的 selectedFiles 或者内部的 localSelectedKeys
  const selectedKeys = onSelectedFilesChange ? selectedFiles : localSelectedKeys

  // 当路径变化时，清空选中的文件
  useEffect(() => {
    const setSelected = onSelectedFilesChange || setLocalSelectedKeys
    setSelected([])
  }, [prefix, onSelectedFilesChange, setLocalSelectedKeys])

  // 加载更多数据
  const handleLoadMore = async () => {
    if (!currentBucket || !hasMore || !nextStartAfter) return
    try {
      await loadObjects(currentBucket, prefix, nextStartAfter)
    } catch (error) {
      console.error('Failed to load more:', error)
    }
  }

  // 无限滚动 hook
  const { sentinelRef } = useInfiniteScroll({
    onLoadMore: handleLoadMore,
    hasMore,
    isLoading,
  })

  const handleSelect = (key: string) => {
    const setSelected = onSelectedFilesChange || setLocalSelectedKeys
    setSelected(
      selectedKeys.includes(key)
        ? selectedKeys.filter((k) => k !== key)
        : [...selectedKeys, key]
    )
  }

  // 将目录前缀转换为统一的 DTO 格式，便于渲染
  // 注意：目录和文件保持后端返回的顺序，不重新排序（否则分页会错乱）
  const dirItems = commonPrefixes.map((prefixItem) => ({
    key: (prefix ? prefix + prefixItem : prefixItem) + '___DIR___',
    name: prefixItem.slice(0, -1),
    size: 0,
    lastModified: '',
    isDir: true,
  }))

  const fileItems = objects.map((obj) => ({
    ...obj,
    name: obj.key.split('/').pop() || obj.key,
    isDir: false,
  }))

  const handleSelectAll = () => {
    const setSelected = onSelectedFilesChange || setLocalSelectedKeys
    const allKeys = [...dirItems.map((item) => item.key), ...fileItems.map((item) => item.key)]
    if (selectedKeys.length === allKeys.length) {
      setSelected([])
    } else {
      setSelected(allKeys)
    }
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-red-600">{error}</p>
        <Button onClick={() => onPreview('___REFRESH___')} className="mt-4">
          重试
        </Button>
      </div>
    )
  }

  return (
    <div className={styles.container} ref={listRef}>
      {/* File list header */}
      <div className={styles.header}>
        <input
          type="checkbox"
          checked={objects.length > 0 && selectedKeys.length === objects.length}
          onChange={handleSelectAll}
          className="mr-3"
        />
        <span className={styles.nameCol}>名称</span>
        <span className={styles.sizeCol}>大小</span>
        <span className={styles.dateCol}>修改时间</span>
        <span className={styles.actionCol}>操作</span>
      </div>

      {/* File list body - scrollable */}
      <div className={styles.body}>
        {/* Parent directory */}
        {prefix && (
          <div
            className={styles.row}
            onClick={() => onPreview('___UP___')}
          >
            <div className="w-3 mr-2" />
            <div className={styles.icon}>📁</div>
            <span className={styles.name}>..</span>
          </div>
        )}

        {/* Sorted items (directories first, then files, keeping backend order) */}
        {/* Directories */}
        {dirItems.map((item) => {
          const isItemSelected = selectedKeys.includes(item.key)
          return (
            <div
              key={item.key}
              className={`${styles.row} ${isItemSelected ? styles.selected : ''}`}
              onClick={() => {
                // 目录单击导航：保持 ___DIR___ 后缀，让 HomePage 识别
                onPreview(item.key)
              }}
            >
              {/* 复选框 */}
              <input
                type="checkbox"
                checked={isItemSelected}
                onChange={(e) => {
                  e.stopPropagation()
                  handleSelect(item.key)
                }}
                onClick={(e: React.MouseEvent) => {
                  e.stopPropagation()
                }}
                className="mr-2"
              />
              <div className={styles.icon}>📁</div>
              <span className={styles.name} title={item.key}>
                {item.name}
              </span>
              <span className={styles.size}>-</span>
              <span className={styles.date}>-</span>
              <span className={styles.actionCol}>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onDownload?.([item.key])
                  }}
                  className="text-blue-600 hover:text-blue-800 text-xs font-medium mr-2"
                  title="下载"
                >
                  下载
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete?.([item.key])
                  }}
                  className="text-red-600 hover:text-red-800 text-xs font-medium"
                  title="删除"
                >
                  删除
                </button>
              </span>
            </div>
          )
        })}

        {/* Files */}
        {fileItems.map((item) => {
          const isItemSelected = selectedKeys.includes(item.key)
          return (
            <div
              key={item.key}
              className={`${styles.row} ${isItemSelected ? styles.selected : ''}`}
              onClick={() => {
                // 文件单击预览
                onPreview(item.key)
              }}
            >
              {/* 复选框 */}
              <input
                type="checkbox"
                checked={isItemSelected}
                onChange={(e) => {
                  e.stopPropagation()
                  handleSelect(item.key)
                }}
                onClick={(e: React.MouseEvent) => {
                  e.stopPropagation()
                }}
                className="mr-2"
              />
              <div className={styles.icon}>
                {item.key.match(/\.(jpg|jpeg|png|gif|bmp|webp)$/i) ? '🖼️' :
                 item.key.match(/\.(pdf)$/i) ? '📄' :
                 item.key.match(/\.(txt|md|json|xml|yaml|yml)$/i) ? '📝' :
                 item.key.match(/\.(mp4|webm|avi|mov|mkv)$/i) ? '🎬' :
                 item.key.match(/\.(mp3|wav|ogg|flac)$/i) ? '🎵' :
                 item.key.match(/\.(pcd)$/i) ? '☁️' :
                 '📄'}
              </div>
              <span className={styles.name} title={item.key}>
                {item.name}
              </span>
              <span className={styles.size}>
                {formatFileSize(item.size)}
              </span>
              <span className={styles.date}>
                {formatDate(item.lastModified)}
              </span>
              <span className={styles.actionCol}>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onDownload?.([item.key])
                  }}
                  className="text-blue-600 hover:text-blue-800 text-xs font-medium mr-2"
                  title="下载"
                >
                  下载
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete?.([item.key])
                  }}
                  className="text-red-600 hover:text-red-800 text-xs font-medium"
                  title="删除"
                >
                  删除
                </button>
              </span>
            </div>
          )
        })}

        {/* Empty state */}
        {dirItems.length === 0 && fileItems.length === 0 && !isLoading && (
          <div className="text-center py-12 text-gray-400">
            <svg className="w-16 h-16 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
            <p>此文件夹为空</p>
          </div>
        )}

        {/* Loading indicator */}
        {isLoading && objects.length > 0 && (
          <div className="text-center py-4 text-gray-500">
            <svg className="animate-spin h-6 w-6 mx-auto" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            <p className="text-sm mt-2">加载中...</p>
          </div>
        )}

        {/* Sentinel for infinite scroll */}
        {hasMore && (
          <div ref={sentinelRef} className="text-center py-4">
            <p className="text-sm text-gray-500">滚动加载更多...</p>
          </div>
        )}
      </div>
    </div>
  )
}
