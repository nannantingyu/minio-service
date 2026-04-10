import { useState, useEffect } from 'react'
import { useFileOperations } from '../../features/file-management/useFileOperations'
import { Breadcrumb } from '../Breadcrumb/Breadcrumb'
import { Button } from '../Button/Button'
import styles from './FileList.module.css'

interface FileListProps {
  bucket: string
  onUpload: () => void
  onPreview: (key: string) => void
}

export function FileList({ bucket, onUpload, onPreview }: FileListProps) {
  const {
    objects,
    commonPrefixes,
    currentPath,
    isLoading,
    error,
    navigateTo,
    navigateUp,
    refresh,
    deleteObjects,
    formatFileSize,
    formatDate,
    getBreadcrumbs,
  } = useFileOperations()

  const [selectedKeys, setSelectedKeys] = useState<string[]>([])

  useEffect(() => {
    refresh()
  }, [bucket, currentPath])

  const handleSelect = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
  }

  const handleSelectAll = () => {
    const allKeys = [...objects.map((o) => o.key)]
    if (selectedKeys.length === allKeys.length) {
      setSelectedKeys([])
    } else {
      setSelectedKeys(allKeys)
    }
  }

  const handleDeleteSelected = async () => {
    if (selectedKeys.length === 0) return
    if (!confirm(`确定要删除选中的 ${selectedKeys.length} 个项目吗？`)) return

    await deleteObjects(bucket, selectedKeys)
    setSelectedKeys([])
  }

  const handleNavigate = (key: string, isDir: boolean) => {
    if (isDir) {
      navigateTo(key)
    } else {
      onPreview(key)
    }
  }

  const breadcrumbs = getBreadcrumbs()

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-red-600">{error}</p>
        <Button onClick={refresh} className="mt-4">
          重试
        </Button>
      </div>
    )
  }

  return (
    <div className={styles.container}>
      {/* Toolbar */}
      <div className={styles.toolbar}>
        <Breadcrumb items={breadcrumbs} onNavigate={navigateTo} />

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={refresh} loading={isLoading}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </Button>

          <Button onClick={onUpload}>
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            上传
          </Button>
        </div>
      </div>

      {/* Bulk actions */}
      {selectedKeys.length > 0 && (
        <div className={styles.bulkActions}>
          <span className="text-sm text-gray-600">已选择 {selectedKeys.length} 个项目</span>
          <Button variant="danger" size="sm" onClick={handleDeleteSelected}>
            删除
          </Button>
        </div>
      )}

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
      </div>

      {/* File list body */}
      <div className={styles.body}>
        {/* Parent directory */}
        {currentPath && (
          <div
            className={styles.row}
            onClick={() => navigateUp()}
          >
            <div className="w-4 mr-3" />
            <div className={styles.icon}>📁</div>
            <span className={styles.name}>..</span>
          </div>
        )}

        {/* Directories (common prefixes) */}
        {commonPrefixes.map((prefix) => (
          <div
            key={prefix}
            className={styles.row}
            onClick={() => handleNavigate(currentPath + prefix, true)}
          >
            <input
              type="checkbox"
              checked={false}
              onChange={() => {}}
              className="mr-3"
              onClick={(e) => e.stopPropagation()}
            />
            <div className={styles.icon}>📁</div>
            <span className={styles.name}>{prefix.slice(0, -1)}</span>
            <span className={styles.size}>-</span>
            <span className={styles.date}>-</span>
          </div>
        ))}

        {/* Files */}
        {objects.map((obj) => (
          <div
            key={obj.key}
            className={`${styles.row} ${selectedKeys.includes(obj.key) ? styles.selected : ''}`}
            onClick={() => handleSelect(obj.key)}
            onDoubleClick={() => handleNavigate(obj.key, false)}
          >
            <input
              type="checkbox"
              checked={selectedKeys.includes(obj.key)}
              onChange={() => {}}
              className="mr-3"
              onClick={(e) => e.stopPropagation()}
            />
            <div className={styles.icon}>
              {obj.key.match(/\.(jpg|jpeg|png|gif|bmp|webp)$/i) ? '🖼️' :
               obj.key.match(/\.(pdf)$/i) ? '📄' :
               obj.key.match(/\.(txt|md|json|xml|yaml|yml)$/i) ? '📝' :
               obj.key.match(/\.(mp4|webm|avi|mov)$/i) ? '🎬' :
               obj.key.match(/\.(mp3|wav|ogg|flac)$/i) ? '🎵' :
               '📄'}
            </div>
            <span
              className={styles.name}
              title={obj.key}
            >
              {obj.key.split('/').pop()}
            </span>
            <span className={styles.size}>{formatFileSize(obj.size)}</span>
            <span className={styles.date}>{formatDate(obj.lastModified)}</span>
          </div>
        ))}

        {/* Empty state */}
        {objects.length === 0 && commonPrefixes.length === 0 && !isLoading && (
          <div className="text-center py-12 text-gray-400">
            <svg className="w-16 h-16 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
            <p>此文件夹为空</p>
          </div>
        )}
      </div>
    </div>
  )
}
