package auth

import (
	"errors"
	"os"
)

var (
	ErrInvalidCredentials = errors.New("invalid username or password")
)

func Authenticate(username, password string) bool {
	appUsername := os.Getenv("APP_USERNAME")
	appPassword := os.Getenv("APP_PASSWORD")

	return username == appUsername && password == appPassword
}
