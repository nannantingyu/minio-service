package main

import (
	"log"
	"os"

	"minio-backend/internal/auth"
	"minio-backend/internal/handler"
	"minio-backend/internal/middleware"
	"minio-backend/internal/proxy"

	"github.com/gin-gonic/gin"
)

func main() {
	// Initialize MinIO client
	if err := proxy.InitMinioClient(); err != nil {
		log.Fatalf("Failed to initialize MinIO client: %v", err)
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	r := gin.Default()

	// Apply middleware
	r.Use(middleware.CORS())
	r.Use(middleware.Logger())
	r.Use(middleware.Recovery())

	// Health check
	r.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok"})
	})

	// Auth routes
	authGroup := r.Group("/api/auth")
	{
		authGroup.POST("/login", handler.Login)
		authGroup.GET("/me", auth.AuthRequired(), handler.GetMe)
	}

	// Object routes
	objects := r.Group("/api/buckets/:bucket/objects", auth.AuthRequired())
	{
		objects.GET("", handler.ListObjectsHandler)
		objects.POST("", handler.UploadObjectHandler)
		objects.GET("/download", handler.DownloadObjectHandler)
		objects.DELETE("", handler.DeleteObjectsHandler)
	}

	// 分片上传路由
	multipart := r.Group("/api/buckets/:bucket/objects/multipart", auth.AuthRequired())
	{
		multipart.POST("/init", handler.InitMultipartUploadHandler)
		multipart.POST("/upload", handler.UploadPartHandler)
		multipart.POST("/complete", handler.CompleteMultipartUploadHandler)
	}

	log.Printf("Server starting on port %s", port)
	if err := r.Run(":"+port); err != nil {
		log.Fatal(err)
	}
}
