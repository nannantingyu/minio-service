export const PART_SIZE = 5 * 1024 * 1024 // 5MB

export function shouldUseMultipart(file: File): boolean {
  return file.size > PART_SIZE
}

export function calculatePartCount(fileSize: number, partSize: number = PART_SIZE): number {
  return Math.ceil(fileSize / partSize)
}

export function formatUploadProgress(loaded: number, total: number): {
  percentage: number
  loadedText: string
  totalText: string
} {
  const percentage = Math.round((loaded / total) * 100)

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
  }

  return {
    percentage,
    loadedText: formatBytes(loaded),
    totalText: formatBytes(total),
  }
}

export function getFileIcon(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() || ''

  if (/\.(jpg|jpeg|png|gif|bmp|webp|svg)$/i.test(ext)) return '🖼️'
  if (/\.(pdf)$/i.test(ext)) return '📄'
  if (/\.(txt|md|json|xml|yaml|yml|log)$/i.test(ext)) return '📝'
  if (/\.(mp4|webm|avi|mov|mkv)$/i.test(ext)) return '🎬'
  if (/\.(mp3|wav|ogg|flac|aac)$/i.test(ext)) return '🎵'
  if (/\.(zip|rar|7z|tar|gz)$/i.test(ext)) return '📦'
  if (/\.(doc|docx)$/i.test(ext)) return '📗'
  if (/\.(xls|xlsx)$/i.test(ext)) return '📊'
  if (/\.(ppt|pptx)$/i.test(ext)) return '📊'

  return '📄'
}
