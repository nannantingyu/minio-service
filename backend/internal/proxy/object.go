package proxy

import (
	"context"
	"io"

	"github.com/minio/minio-go/v7"
)

// ObjectInfo 对象信息类型别名
type ObjectInfo = minio.ObjectInfo

// ListObjects 列出桶中的对象
// bucketName: 桶名
// prefix: 对象前缀过滤
// recursive: 是否递归列出子目录
func ListObjects(bucketName, prefix string, recursive bool) []ObjectInfo {
	opts := minio.ListObjectsOptions{
		Prefix:    prefix,
		Recursive: recursive,
	}

	objects := []ObjectInfo{}
	for obj := range GetClient().ListObjects(context.Background(), bucketName, opts) {
		objects = append(objects, obj)
	}
	return objects
}

// GetObject 获取对象
// 返回读取器和对象信息
func GetObject(bucketName, objectName string) (io.ReadCloser, *minio.ObjectInfo, error) {
	obj, err := GetClient().GetObject(context.Background(), bucketName, objectName, minio.GetObjectOptions{})
	if err != nil {
		return nil, nil, err
	}

	info, err := obj.Stat()
	if err != nil {
		return nil, nil, err
	}

	return obj, &info, nil
}

// PutObject 上传对象
func PutObject(bucketName, objectName string, reader io.Reader, objectSize int64, contentType string) (minio.UploadInfo, error) {
	return GetClient().PutObject(context.Background(), bucketName, objectName, reader, objectSize, minio.PutObjectOptions{
		ContentType: contentType,
	})
}

// CopyObject 复制对象
func CopyObject(bucketName, objectName, destBucket, destObject string) (minio.UploadInfo, error) {
	src := minio.CopySrcOptions{
		Bucket: bucketName,
		Object: objectName,
	}
	dest := minio.CopyDestOptions{
		Bucket: destBucket,
		Object: destObject,
	}
	return GetClient().CopyObject(context.Background(), dest, src)
}

// RemoveObject 删除单个对象
func RemoveObject(bucketName, objectName string) error {
	return GetClient().RemoveObject(context.Background(), bucketName, objectName, minio.RemoveObjectOptions{})
}

// RemoveObjects 批量删除对象
func RemoveObjects(bucketName string, objectsCh <-chan minio.ObjectInfo) <-chan minio.RemoveObjectError {
	return GetClient().RemoveObjects(context.Background(), bucketName, objectsCh, minio.RemoveObjectsOptions{})
}
