#app/routers/auth.py( POST /auth/register, POST /auth/login, GET /auth/me)

import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.deps import get_current_user
from app.core.email import send_email
from app.core.security import (hash_password, verify_password, sha256, create_token, read_token, create_access_token)
from app.db.session import get_db
from app.db.models import User, TeacherInvite
from app.schemas.auth import (RegisterIn, EmailIn, TokenIn, ResetIn, GoogleIn, UserOut, TokenOut, Message)

router= APIRouter(prefix="/auth", tags=["auth"])

def find_user(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email)== email.lower()))

def login_response(user: User) -> dict:
    return{"access_token": create_access_token(user.id,user.role), "role": user.role}

def send_verification(tasks: BackgroundTasks, user: User) -> None:
    token = create_token(user.id, "verify", 60*24)
    tasks.add_task(send_email, user.email, "Verify your email",
                   f"Open this link to verify your account:\n{settings.frontend_url}/verify-email?token={token}\n" "If you did not sign up, ignore this email.")



@router.post("/register", response_model=UserOut, status_code=201) #response_model=UserOut guarantees that hashed password is never sent back
def register(body: RegisterIn, db: Session = Depends(get_db)):   
    # Check if user already exists
    if db.scalar(select(User).where(User.email == body.email)):
        raise HTTPException(status_code=409, detail="Email already registered") #refuses duplicate email

    # Create new user
    hashed_password = hash_password(body.password) # hashes password
    user = User(email=body.email, hashed_password=hashed_password, role="student") #forces role to student
    db.add(user)
    db.commit()
    db.refresh(user)
    return user

@router.post("/login", response_model=TokenOut) 
def login(form: OAuth2PasswordRequestForm = Depends(), db:Session = Depends(get_db)):
    # Check if user exists, verify password and return a token
    user = db.scalar(select(User).where(User.email == form.username))
    if not user or not verify_password(form.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials i.e wrong email or password")
    # Create and return access token
    return {"access_token": create_access_token(str(user.id), user.role), "token_type": "bearer"}

@router.get("/me", response_model=UserOut)
# returns the logged in user
def me(user: User = Depends(get_current_user)):
    return user