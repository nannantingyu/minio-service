import { useCallback } from 'react'
import { useFileStore } from '../../stores/fileStore'

export function useFileOperations() {
  const {
    currentBucket,
    currentPath,
    objects,
    commonPrefixes,
    isLoading,
    error,
    uploadProgress,
    setCurrentBucket,
    setCurrentPath,
    loadObjects,
    uploadFile,
    deleteObjects,
    clearError,
  } = useFileStore()

  const navigateTo = useCallback((path: string) => {
    setCurrentPath(path)
    if (currentBucket) {
      loadObjects(currentBucket, path)
    }
  }, [currentBucket, setCurrentPath, loadObjects])

  const navigateUp = useCallback(() => {
    if (currentPath) {
      const parentPath = currentPath.split('/').slice(0, -1).join('/')
      navigateTo(parentPath)
    }
  }, [currentPath, navigateTo])

  const refresh = useCallback(() => {
    if (currentBucket) {
      loadObjects(currentBucket, currentPath)
    }
  }, [currentBucket, currentPath, loadObjects])

  const getBreadcrumbs = useCallback(() => {
    const items: Array<{ label: string; path: string }> = [
      { label: '根目录', path: '' }
    ]

    if (currentPath) {
      const parts = currentPath.split('/').filter(Boolean)
      let accumulatedPath = ''

      parts.forEach((part, index) => {
        accumulatedPath = parts.slice(0, index + 1).join('/')
        items.push({
          label: part,
          path: accumulatedPath + '/'
        })
      })
    }

    return items
  }, [currentPath])

  const formatFileSize = useCallback((bytes: number): string => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
  }, [])

  const formatDate = useCallback((dateString: string): string => {
    const date = new Date(dateString)
    return date.toLocaleString('zh-CN')
  }, [])

  return {
    // State
    currentBucket,
    currentPath,
    objects,
    commonPrefixes,
    isLoading,
    error,
    uploadProgress,

    // Actions
    setCurrentBucket,
    navigateTo,
    navigateUp,
    refresh,
    loadObjects,
    uploadFile,
    deleteObjects,
    clearError,

    // Utilities
    getBreadcrumbs,
    formatFileSize,
    formatDate,
  }
}
