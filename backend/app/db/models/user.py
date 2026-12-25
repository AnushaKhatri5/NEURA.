# app/db/models/user.py
from datetime import datetime
import uuid
from sqlalchemy import String, Text, DateTime, func, false
from sqlalchemy.orm import Mapped, mapped_column
from app.db.session import Base

class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)  
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(10), default="student")  # student or teacher
    is_verified: Mapped[bool] = mapped_column(default=False, server_default= false())
    google_sub: Mapped[str | None] = mapped_column(String(64), unique=True) 
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())