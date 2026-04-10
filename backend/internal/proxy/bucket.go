package proxy

import (
	"context"

	"github.com/minio/minio-go/v7"
)

// ListBuckets 列出所有桶
func ListBuckets() ([]minio.BucketInfo, error) {
	return GetClient().ListBuckets(context.Background())
}

// MakeBucket 创建新桶
func MakeBucket(bucketName string) error {
	return GetClient().MakeBucket(context.Background(), bucketName, minio.MakeBucketOptions{})
}

// BucketExists 检查桶是否存在
func BucketExists(bucketName string) (bool, error) {
	return GetClient().BucketExists(context.Background(), bucketName)
}

// RemoveBucket 删除桶（先删除所有对象）
func RemoveBucket(bucketName string) error {
	// 首先删除所有对象
	err := RemoveAllObjects(bucketName)
	if err != nil {
		return err
	}
	return GetClient().RemoveBucket(context.Background(), bucketName)
}

// RemoveAllObjects 删除桶中的所有对象
func RemoveAllObjects(bucketName string) error {
	ch := GetClient().RemoveObjects(context.Background(), bucketName, getObjectsCh(bucketName), minio.RemoveObjectsOptions{})
	for result := range ch {
		if result.Err != nil {
			return result.Err
		}
	}
	return nil
}

// BucketExists 检查桶是否存在（已导出供 handler 使用）
func BucketExistsFunc(bucketName string) (bool, error) {
	return GetClient().BucketExists(context.Background(), bucketName)
}

// getObjectsCh 获取对象列表通道
func getObjectsCh(bucketName string) <-chan minio.ObjectInfo {
	ch := make(chan minio.ObjectInfo)
	go func() {
		defer close(ch)
		opts := minio.ListObjectsOptions{Recursive: true}
		for obj := range GetClient().ListObjects(context.Background(), bucketName, opts) {
			ch <- obj
		}
	}()
	return ch
}
