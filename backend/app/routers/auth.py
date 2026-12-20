#app/routers/auth.py( POST /auth/register, POST /auth/login, GET /auth/me)

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.db.models import User
from app.core.security import hash_password, verify_password, create_access_token
from app.core.deps import get_current_user
from app.schemas.auth import RegiterIn, UserOut, TokenOut

router= APIRouter(prefix="/auth", tags=["auth"])

@router.post("/register", response_model=UserOut, status_code=201) #response_model=UserOut guarantees that hashed password is never sent back
def register(body: RegiterIn, db: Session = Depends(get_db)):   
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