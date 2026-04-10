package upload

import (
	"context"
	"io"

	"minio-backend/internal/proxy"

	"github.com/minio/minio-go/v7"
)

type MultipartUpload struct {
	UploadID string
	Bucket   string
	Key      string
}

type InitMultipartRequest struct {
	Key         string `json:"key" binding:"required"`
	ContentType string `json:"contentType"`
	Size        int64  `json:"size"`
	MD5         string `json:"md5"`
}

type InitMultipartResponse struct {
	UploadID string `json:"uploadId"`
	PartSize int64  `json:"partSize"`
}

type UploadPartRequest struct {
	UploadID   string `form:"uploadId" binding:"required"`
	PartNumber int    `form:"partNumber" binding:"required,min=1,max=10000"`
}

type UploadPartResponse struct {
	ETag       string `json:"etag"`
	PartNumber int    `json:"partNumber"`
}

type CompleteRequest struct {
	UploadID string `json:"uploadId" binding:"required"`
	Parts    []struct {
		PartNumber int    `json:"partNumber"`
		ETag       string `json:"etag"`
	} `json:"parts" binding:"required"`
}

// InitMultipartUpload 初始化分片上传
func InitMultipartUpload(bucket, key, contentType string) (*MultipartUpload, error) {
	core := proxy.GetCoreClient()
	uploadID, err := core.NewMultipartUpload(context.Background(), bucket, key, minio.PutObjectOptions{
		ContentType: contentType,
	})
	if err != nil {
		return nil, err
	}

	return &MultipartUpload{
		UploadID: uploadID,
		Bucket:   bucket,
		Key:      key,
	}, nil
}

// UploadPart 上传分片
func UploadPart(bucket, key, uploadID string, partNumber int, reader io.Reader, partSize int64) (string, error) {
	core := proxy.GetCoreClient()
	part, err := core.PutObjectPart(context.Background(), bucket, key, uploadID, partNumber, reader, partSize, minio.PutObjectPartOptions{})
	if err != nil {
		return "", err
	}
	return part.ETag, nil
}

// CompleteMultipartUpload 完成分片上传
func CompleteMultipartUpload(bucket, key, uploadID string, parts []minio.CompletePart) (minio.UploadInfo, error) {
	core := proxy.GetCoreClient()
	return core.CompleteMultipartUpload(context.Background(), bucket, key, uploadID, parts, minio.PutObjectOptions{})
}

// AbortMultipartUpload 取消分片上传
func AbortMultipartUpload(bucket, key, uploadID string) error {
	core := proxy.GetCoreClient()
	return core.AbortMultipartUpload(context.Background(), bucket, key, uploadID)
}

// CalculatePartSize 计算合适的分片大小
func CalculatePartSize(totalSize int64) int64 {
	// MinIO 最小分片大小 5MB
	const minPartSize = 5 * 1024 * 1024
	if totalSize <= minPartSize*10000 {
		return minPartSize
	}
	return (totalSize / 10000) + 1
}
