package handler

import (
	"fmt"
	"io"
	"net/http"
	"path"
	"strings"

	"minio-backend/internal/proxy"
	"minio-backend/internal/upload"

	"github.com/gin-gonic/gin"
	"github.com/minio/minio-go/v7"
)

type ListObjectsRequest struct {
	Prefix    string `form:"prefix"`
	Recursive bool   `form:"recursive"`
}

type ListObjectsResponse struct {
	Objects        []ObjectDTO `json:"objects"`
	CommonPrefixes []string    `json:"commonPrefixes"`
}

type ObjectDTO struct {
	Key          string `json:"key"`
	Size         int64  `json:"size"`
	LastModified string `json:"lastModified"`
	ETag         string `json:"etag"`
	IsDir        bool   `json:"isDir"`
}

// ListObjectsHandler 列出对象处理器
func ListObjectsHandler(c *gin.Context) {
	bucket := c.Param("bucket")
	var req ListObjectsRequest

	if err := c.ShouldBindQuery(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// 先检查桶是否存在
	exists, err := proxy.BucketExistsFunc(bucket)
	if err != nil || !exists {
		c.JSON(http.StatusNotFound, gin.H{"error": "bucket not found"})
		return
	}

	minioObjects := proxy.ListObjects(bucket, req.Prefix, req.Recursive)

	objects := []ObjectDTO{}
	commonPrefixes := make(map[string]bool)

	for _, obj := range minioObjects {
		if obj.Key == req.Prefix {
			continue
		}

		// 计算相对路径
		relPath := strings.TrimPrefix(obj.Key, req.Prefix)

		// 检查是否是目录（包含/）
		if idx := strings.Index(relPath, "/"); idx != -1 && !req.Recursive {
			dirName := relPath[:idx+1]
			if !commonPrefixes[dirName] {
				commonPrefixes[dirName] = true
			}
			continue
		}

		objects = append(objects, ObjectDTO{
			Key:          obj.Key,
			Size:         obj.Size,
			LastModified: obj.LastModified.Format("2006-01-02T15:04:05Z07:00"),
			ETag:         strings.Trim(obj.ETag, "\""),
			IsDir:        false,
		})
	}

	prefixes := []string{}
	for p := range commonPrefixes {
		prefixes = append(prefixes, p)
	}

	c.JSON(http.StatusOK, ListObjectsResponse{
		Objects:        objects,
		CommonPrefixes: prefixes,
	})
}

// UploadObjectHandler 上传对象处理器
func UploadObjectHandler(c *gin.Context) {
	bucket := c.Param("bucket")
	key := c.PostForm("key")

	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "missing file"})
		return
	}

	f, err := file.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer f.Close()

	_, err = proxy.PutObject(bucket, key, f, file.Size, file.Header.Get("Content-Type"))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"key": key, "size": file.Size})
}

// DownloadObjectHandler 下载对象处理器
func DownloadObjectHandler(c *gin.Context) {
	bucket := c.Param("bucket")
	key := c.Query("key")

	obj, info, err := proxy.GetObject(bucket, key)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	defer obj.Close()

	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=\"%s\"", path.Base(key)))
	c.Header("Content-Type", info.ContentType)
	c.Header("Content-Length", fmt.Sprintf("%d", info.Size))
	io.Copy(c.Writer, obj)
}

// DeleteObjectsHandler 删除对象处理器
func DeleteObjectsHandler(c *gin.Context) {
	bucket := c.Param("bucket")
	var req struct {
		Keys []string `json:"keys"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	objectsCh := make(chan minio.ObjectInfo, len(req.Keys))
	go func() {
		defer close(objectsCh)
		for _, key := range req.Keys {
			objectsCh <- minio.ObjectInfo{Key: key}
		}
	}()

	errors := []gin.H{}
	deleted := []string{}

	for result := range proxy.RemoveObjects(bucket, objectsCh) {
		if result.Err != nil {
			errors = append(errors, gin.H{"key": result.ObjectName, "error": result.Err.Error()})
		} else {
			deleted = append(deleted, result.ObjectName)
		}
	}

	c.JSON(http.StatusOK, gin.H{"deleted": deleted, "errors": errors})
}

// InitMultipartUploadHandler 初始化分片上传处理器
func InitMultipartUploadHandler(c *gin.Context) {
	bucket := c.Param("bucket")
	var req upload.InitMultipartRequest

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	contentType := req.ContentType
	if contentType == "" {
		contentType = "application/octet-stream"
	}

	multipart, err := upload.InitMultipartUpload(bucket, req.Key, contentType)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// 计算分片大小（默认 5MB）
	partSize := int64(5 * 1024 * 1024)
	if req.Size > 0 {
		partSize = upload.CalculatePartSize(req.Size)
	}

	c.JSON(http.StatusOK, upload.InitMultipartResponse{
		UploadID: multipart.UploadID,
		PartSize: partSize,
	})
}

// UploadPartHandler 上传分片处理器
func UploadPartHandler(c *gin.Context) {
	bucket := c.Param("bucket")
	key := c.Query("key")
	var req upload.UploadPartRequest

	if err := c.ShouldBindQuery(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	body := c.Request.Body
	defer body.Close()

	etag, err := upload.UploadPart(bucket, key, req.UploadID, req.PartNumber, body, c.Request.ContentLength)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, upload.UploadPartResponse{
		ETag:       etag,
		PartNumber: req.PartNumber,
	})
}

// CompleteMultipartUploadHandler 完成分片上传处理器
func CompleteMultipartUploadHandler(c *gin.Context) {
	bucket := c.Param("bucket")
	key := c.Query("key")
	var req upload.CompleteRequest

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	parts := make([]minio.CompletePart, len(req.Parts))
	for i, part := range req.Parts {
		parts[i] = minio.CompletePart{
			PartNumber: part.PartNumber,
			ETag:       part.ETag,
		}
	}

	info, err := upload.CompleteMultipartUpload(bucket, key, req.UploadID, parts)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"key":  key,
		"size": info.Size,
		"etag": info.ETag,
	})
}
