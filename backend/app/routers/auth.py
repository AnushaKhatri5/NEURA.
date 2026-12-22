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

def use_invite(db: Session, code:str, email:str) -> None:
    #row lock: two people cannot use the same code at the same moment
    invite= db.scalar(select(TeacherInvite).where(
        TeacherInvite.code_hash == sha256(code.strip()),
        TeacherInvite.email == email,
        TeacherInvite.used_at.is_(None),
        TeacherInvite.expires_t > datetime.now(timezone.utc),
    ).with_for_update())
    if invite is None:
        raise HTTPException(400,"Invalid or expired teacher code for this email")
    invite.used_at = datetime.now(timezone.utc)

@router.post("/register", response_model= Message, status_code=201) 
def register(body: RegisterIn, tasks: BackgroundTasks, db: Session = Depends(get_db)):   
    user = find_user(db, body.email)
    # Check if user already exists
    # A valid teacher code may replace an account that was never verified
    if user and (user.is_verified or not body.invite_code):
        raise HTTPException(status_code=409, detail="Email is  already registered. Sign in or reset your password") #refuses duplicate email
    role="student"
    if body.invite_code:
        use_invite(db, body.invite_code, body.email)
        role = "teacher"
    # Create new user
    if user is None:
        user= User(email=body.email)
        db.add(user)
    user.name, user.role = body.name, role
    user.password_hash = hash_password(body.password)
    db.commit()
    send_verification(tasks, user)
    return {"message": "Check your email to verify your account"}

@router.post("/verify_email",response_model=Message)
def verify_email(body: TokenIn, db: Session = Depends(get_db)):
    data = read_token(body.token,"verify")
    user = db.get(User, uuid.UUID(data["sub"])) if data else None
    if user is None:
        raise HTTPException(400, "This link is invalid or has expired")
    user.is_verified = True
    db.commit()
    return{"message":"Email verified. You can sign in now."}

@router.post("/resend_verification",response_model=Message)
def resend(body: EmailIn, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    user = find_user(db, body.email)
    if user and not user.is_verified:
        send_verification(tasks, user)
    return {"message": "If that account needs verification, we sent a new link."}

@router.post("/login", response_model=TokenOut) 
def login(form: OAuth2PasswordRequestForm = Depends(), db:Session = Depends(get_db)):
    # Check if user exists, verify password and return a token
    user = find_user(db, form.username)
    if not user or not verify_password(form.password, user.password_hash): 
        raise HTTPException(401,"Wrong email or password")
    if not user.is_verified:
        raise HTTPException(403, "Please verify your email first")
    return login_response(user)

@router.post("/google", response_model=TokenOut) 
def google_login(body: GoogleIn, db: Session= Depends(get_db)):
    try:
        info = id_token.verify_oauth2_token(
            body.credential, google_requests.Request(),settings.google_client_id)
    except ValueError:
        raise HTTPException(401, "Google sign-in failed")
    if not settings.google_client_id or not info.get("email_verified"):
        raise HTTPException(401, "Google sign-in failed")
    email = info["email"].lower()
    user = db.scalar(select(User).where(User.google_sub == info["sub"])) or find_user(db, email)
    if user is None:
        user= User(email=email, name= info.get("name", email)[:100], role="student")
        db.add(user)
    elif not user.is_verified:
        user.password_hash= None #someone else may have set it before the real owner arrived
    user.google_sub, user.is_verified=info["sub"], True
    db.commit()
    return login_response(user)

@router.post("/forgot-password", response_model=Message)
def forgot_passwrd( body: EmailIn, tasks: BackgroundTasks, db: Session= Depends(get_db)):
    user= find_user(db,body.email)
    if user:
        token= create_token(user.id, "reset",  30, pw=sha256(user.password_hash)) 
        tasks.add_task(send_email, user.email, "Reset your password", f"This link works once, for 30 minutes:\n{settings.frontend_url}/reset-password?token={token}")
        #same answer either way, so nobody can test which emails exist
    return{"message": "If that email is registered, we sent a reset link."}

@router.post("/reset-password", response_model=Message)
def reset_password(body: ResetIn, db: Session = Depends(get_db)):
    data = read_token(body.token, "reset")
    user= db.get(User, uuid.UUID(data["sub"])) if data else None
    #the old password's fingerprint no longer matches after one use
    if user is None or data["pw"] != sha256(user.password_hash):
        raise HTTPException(400, "This link is invalid or has expired")
    user.password_hash= hash_password(body.password)
    user.is_verified = True
    db.commit()
    return{"message":"Password changed. You can sign in now."}

@router.get("/me", response_model=UserOut)
# returns the logged in user
def me(user: User = Depends(get_current_user)):
    return user