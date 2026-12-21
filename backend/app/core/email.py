# app/core/email.py(send email)

import smtplib
from email.message import EmailMessage
from app.core.config import settings

def send_email(to: str, subject:str, body:str) -> None:
    if not settings.smtp_host:
        print(f"\n--- EMAIL to {to}: {subject}\n{body}\n---", flush=True)
        return
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.smtp_user, to, subject
    msg.set_content(body)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as s:
        s.starttls()
        s.login(settings.smtp_user, settings.smtp_password)
        s.send_message(msg)


