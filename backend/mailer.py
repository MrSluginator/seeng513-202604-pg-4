"""Sends the password reset email."""

import logging
import os
import smtplib
from email.message import EmailMessage

logger = logging.getLogger("flare.mail")


def reset_link(token: str) -> str:
    base = os.getenv("FRONTEND_URL", "http://localhost:4200").rstrip("/")
    return f"{base}/reset-password?token={token}"


def send_reset_email(to: str, token: str) -> None:
    """Email the reset link, or print it when no mail server is set up.

    Set SMTP_HOST (and SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM) to send
    real email.
    """
    link = reset_link(token)
    host = os.getenv("SMTP_HOST")
    if not host:
        print(f"[password reset] link for {to}: {link}", flush=True)
        return

    message = EmailMessage()
    message["Subject"] = "Reset your Flare password"
    message["From"] = os.getenv("SMTP_FROM", "no-reply@flare.example.com")
    message["To"] = to
    message.set_content(
        "Someone asked to reset the password for your Flare account.\n\n"
        f"Choose a new password here (the link works once, for 30 minutes):\n{link}\n\n"
        "If this wasn't you, you can ignore this email."
    )
    try:
        port = int(os.getenv("SMTP_PORT", "587"))
        with smtplib.SMTP(host, port, timeout=10) as smtp:
            if os.getenv("SMTP_STARTTLS", "true").lower() != "false":
                smtp.starttls()
            user = os.getenv("SMTP_USER")
            if user:
                smtp.login(user, os.getenv("SMTP_PASSWORD", ""))
            smtp.send_message(message)
    except (OSError, ValueError, smtplib.SMTPException):
        # The caller already answered the request, so just record the failure.
        logger.exception("could not send the password reset email")
