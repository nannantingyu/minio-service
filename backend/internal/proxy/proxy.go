package proxy

import (
	"os"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

var minioClient *minio.Client

// InitMinioClient 初始化 MinIO 客户端
// 从环境变量读取配置：MINIO_ENDPOINT, MINIO_ACCESS_KEY, MINIO_SECRET_KEY
func InitMinioClient() error {
	endpoint := os.Getenv("MINIO_ENDPOINT")
	accessKey := os.Getenv("MINIO_ACCESS_KEY")
	secretKey := os.Getenv("MINIO_SECRET_KEY")

	client, err := minio.New(endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(accessKey, secretKey, ""),
		Secure: false,
	})
	if err != nil {
		return err
	}

	minioClient = client
	return nil
}

// GetClient 获取 MinIO 客户端实例
func GetClient() *minio.Client {
	return minioClient
}
