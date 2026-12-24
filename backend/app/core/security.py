# app/core/security.py (password and token tools)

import hashlib
from datetime import datetime, timedelta, timezone
import jwt
from pwdlib import PasswordHash
from app.core.config import settings

_hasher = PasswordHash.recommended()

def hash_password(plain: str) -> str:   #scrambles password for storing
    return _hasher.hash(plain)

def verify_password(plain: str, hashed: str | None) -> bool:  #checks typed password against scrambled password and google only accounts have no password
    return bool(hashed) and _hasher.verify(plain, hashed)

def sha256(text:str | None) -> str:
    return hashlib.sha256((text or "").encode()).hexdigest()

def create_token(user_id, purpose: str,minutes: int, **extra) -> str: # makes signed login token with user id,purpose and expiry
    exp = datetime.now(timezone.utc) + timedelta(minutes=minutes)
    payload = {
        "sub": str(user_id),
        "purpose": purpose,
        "exp": exp,
        **extra
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.algorithm)

def read_token(token: str, purpose:str)-> dict | None:
    try:
        data = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
    except jwt.PyJWTError:
        return None
    #stops an emailed link from being used as a login token
    return data if data.get("purpose") == purpose else None

def create_access_token(user_id, role:str) -> str:
    return create_token(user_id, "access", settings.access_token_expire_minutes, role=role)