import { useState, useCallback } from 'react'
import { Layout } from '../components/Layout/Layout'
import { FileList } from '../components/FileList/FileList'
import { FileUploader } from '../components/FileUploader/FileUploader'
import { FilePreview } from '../components/FilePreview/FilePreview'
import { useFileStore } from '../stores/fileStore'
import { Button } from '../components/Button/Button'
import { useAuthStore } from '../stores/authStore'

// Simple bucket selector for now
const DEFAULT_BUCKET = 'test-bucket'

export function HomePage() {
  const [bucket, setBucket] = useState(DEFAULT_BUCKET)
  const [showUploader, setShowUploader] = useState(false)
  const [previewFileKey, setPreviewFileKey] = useState<string | null>(null)

  const { setCurrentBucket } = useFileStore()
  const { user } = useAuthStore()

  const handlePreview = useCallback((key: string) => {
    setPreviewFileKey(key)
  }, [])

  const handleClosePreview = useCallback(() => {
    setPreviewFileKey(null)
  }, [])

  const handleBucketChange = (newBucket: string) => {
    setBucket(newBucket)
    setCurrentBucket(newBucket)
  }

  return (
    <Layout>
      <div className="space-y-4">
        {/* Bucket Selector */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <label htmlFor="bucket" className="text-sm font-medium text-gray-700">
              存储桶：
            </label>
            <input
              id="bucket"
              type="text"
              value={bucket}
              onChange={(e) => handleBucketChange(e.target.value)}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="输入存储桶名称"
            />
            <Button
              onClick={() => handleBucketChange(bucket)}
              variant="secondary"
              size="sm"
            >
              切换
            </Button>
          </div>

          <div className="text-sm text-gray-600">
            欢迎，{user?.username}
          </div>
        </div>

        {/* File List */}
        <FileList
          key={bucket}
          bucket={bucket}
          onUpload={() => setShowUploader(true)}
          onPreview={handlePreview}
        />
      </div>

      {/* Upload Modal */}
      <FileUploader
        bucket={bucket}
        isOpen={showUploader}
        onClose={() => setShowUploader(false)}
      />

      {/* Preview Modal */}
      {previewFileKey && (
        <FilePreview
          bucket={bucket}
          fileKey={previewFileKey}
          isOpen={true}
          onClose={handleClosePreview}
        />
      )}
    </Layout>
  )
}
