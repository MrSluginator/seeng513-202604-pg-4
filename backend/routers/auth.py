"""Signup and login."""

import hmac
import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth_schemas import(
    AuthResponse,
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    ResetPasswordRequest,
    SignupRequest,
    UserMe,
)
from db.database import get_db
from db.models.user import User
from mailer import send_reset_email
from ratelimit import login_limiter
from security import (
    create_access_token,
    create_reset_token,
    decode_reset_token,
    dummy_hash,
    hash_password,
    password_fingerprint,
    verify_password,
)

logger = logging.getLogger("flare.auth")
router = APIRouter(prefix="/auth", tags=["auth"])


def _auth_response(user: User) -> AuthResponse:
    return AuthResponse(
        access_token=create_access_token(user.id),
        user=UserMe.model_validate(user),
    )


@router.post("/signup", response_model=AuthResponse, status_code=201)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> AuthResponse:
    email = payload.email.lower()
    taken = db.scalar(
        select(User.id).where(
            or_(
                func.lower(User.email) == email,
                func.lower(User.username) == payload.username.lower(),
            )
        )
    )
    if taken is not None:
        logger.info("signup rejected: username or email already in use")
        raise HTTPException(status_code=409, detail="Username or email already in use")

    # account_type is never read from the request: new accounts are always
    # "standard", and only an admin can change that later.
    user = User(
        username=payload.username,
        email=email,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # Someone signed up with the same details between our check and the insert.
        db.rollback()
        logger.info("signup rejected: username or email already in use")
        raise HTTPException(status_code=409, detail="Username or email already in use")
    db.refresh(user)
    logger.info("signup ok: user=%s", user.id)
    return _auth_response(user)


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest, request: Request, db: Session = Depends(get_db)
) -> AuthResponse:
    email = payload.email.lower()
    client_ip = request.client.host if request.client else "unknown"
    limit_key = f"{client_ip}|{email}"
    try:
        login_limiter.check(limit_key)
    except HTTPException:
        logger.warning(
            "login blocked, too many failures: ip=%s email=%s", client_ip, email
        )
        raise

    user = db.scalar(select(User).where(func.lower(User.email) == email))

    # Always run one password check, even for an unknown email, so the response
    # time doesn't reveal whether the account exists.
    stored_hash = user.password_hash if user is not None else dummy_hash()
    password_ok = verify_password(payload.password, stored_hash)

    if user is None or not password_ok:
        login_limiter.record_failure(limit_key)
        logger.warning("login failed: ip=%s email=%s", client_ip, email)
        # The same message for "no such email" and "wrong password".
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    login_limiter.reset(limit_key)
    logger.info("login ok: user=%s", user.id)
    return _auth_response(user)


@router.post("/forgot-password", response_model=MessageResponse, status_code=202)
def forgot_password(
    payload: ForgotPasswordRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Ask for a password reset link.
 
    The answer is the same whether or not the email has an account, so this
    can't be used to find out who is registered. The link is sent after the
    response, so the response time doesn't give it away either.
    """
    email = payload.email.lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is not None:
        token = create_reset_token(user.id, user.password_hash)
        background.add_task(send_reset_email, user.email, token)
        logger.info("password reset requested: user=%s", user.id)
    else:
        logger.info("password reset requested for an unknown email")
    return MessageResponse(
        message="If that email has an account, a reset link is on its way."
    )
 
 
def _invalid_reset_link() -> HTTPException:
    return HTTPException(
        status_code=400, detail="This reset link is invalid or has expired"
    )
 
 
@router.post("/reset-password", response_model=MessageResponse)
def reset_password(
    payload: ResetPasswordRequest, db: Session = Depends(get_db)
) -> MessageResponse:
    """Set a new password using the token from the reset link.
 
    A link works once: it carries a fingerprint of the old password, so it stops
    matching as soon as the password changes.
    """
    decoded = decode_reset_token(payload.token)
    if decoded is None:
        raise _invalid_reset_link()
    user_id, fingerprint = decoded
 
    user = db.get(User, user_id)
    if user is None or not hmac.compare_digest(
        fingerprint, password_fingerprint(user.password_hash)
    ):
        raise _invalid_reset_link()
 
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    logger.info("password reset ok: user=%s", user.id)
    return MessageResponse(message="Your password has been changed. You can log in.")
 