# app/schemas/auth.py

import uuid
from typing import Annotated
from pydantic import BaseModel, ConfigDict, EmailStr, Field, AfterValidator

Email = Annotated[EmailStr, AfterValidator(str.lower)] # EmailStr rejects text that is not an email
Password = Annotated[str, Field(min_length=8, max_length=128)]

class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: Email 
    password: Password
    invite_code: str | None = None

class EmailIn(BaseModel):
    email: Email

class TokenIn(BaseModel):
    token: str

class ResetIn(BaseModel):
    password: Password

class GoogleIn(BaseModel):
    credential:str

class UserOut(BaseModel): # what we show about a user
    model_config = ConfigDict(from_attributes=True) # true->lets pydantic read a db object instead f a dictionary
    id: uuid.UUID
    name: str
    email: EmailStr
    role: str

class TokenOut(BaseModel): #access token
    access_token: str
    token_type: str = "bearer"
    role: str

class Message(BaseModel):
    message: str