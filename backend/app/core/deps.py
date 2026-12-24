# app/core/deps.py  (small functions(dependencies) to get user from token and check role)
#FastAPI runs these functions(dependencies) before the route

import uuid
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from app.core.config import settings
from app.db.session import get_db
from app.db.models import User
from app.core.security import read_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User: # reads the token, finds user or returns 401
    data = read_token(token, "access")
    user = db.get (User, uuid.UUID(data["sub"])) if data else None
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token", headers={"WWW-Authenticate":"Bearer"})
    return user

def require_role(*roles: str): #checks if user has role to access endpoint, returns 403 if not
    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=403, detail="You do not have access to this")
        return user
    return checker
        