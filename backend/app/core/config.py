# app/core/config.py  (Reads .env using BaseSettings)
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    database_url: str
    secret_key: str
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    frontend_url: str = "http://localhost:5173"
    google_client_id: str =""
    smtp_host: str = ""    # empty = print email links in the terminal
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    model_config = SettingsConfigDict(env_file=".env")

settings = Settings()

