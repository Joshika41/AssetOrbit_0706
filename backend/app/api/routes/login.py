import logging
from datetime import timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.security import OAuth2PasswordRequestForm
from sqlmodel import select

from app import crud
from app.api.deps import CurrentUser, SessionDep, get_current_active_superuser
from app.core import security
from app.core.config import settings
from app.models import Message, NewPassword, Token, User, UserPublic, UserUpdate
from app.services.request_limits import limit_auth
from app.utils import (
    generate_password_reset_token,
    generate_reset_password_email,
    send_email,
    verify_password_reset_token,
)

router = APIRouter(tags=["login"])
logger = logging.getLogger(__name__)


@router.post("/login/access-token", dependencies=[Depends(limit_auth(30))])
def login_access_token(
    session: SessionDep, form_data: Annotated[OAuth2PasswordRequestForm, Depends()]
) -> Token:
    """
    OAuth2 compatible token login, get an access token for future requests
    """
    if len(form_data.username) > 255 or len(form_data.password) > 128:
        raise HTTPException(400, "Incorrect email or password")
    user = crud.authenticate(
        session=session, email=form_data.username, password=form_data.password
    )
    if not user or not user.is_active:
        raise HTTPException(status_code=400, detail="Incorrect email or password")
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    return Token(
        access_token=security.create_access_token(
            user.id,
            expires_delta=access_token_expires,
            hashed_password=user.hashed_password,
        )
    )


@router.post("/login/test-token", response_model=UserPublic)
def test_token(current_user: CurrentUser) -> Any:
    """
    Test access token
    """
    return current_user


@router.post("/password-recovery/{email}", dependencies=[Depends(limit_auth(6))])
def recover_password(email: str, session: SessionDep) -> Message:
    """
    Password Recovery
    """
    if not settings.emails_enabled:
        raise HTTPException(
            503, "Password recovery email is unavailable. Contact an administrator."
        )
    user = crud.get_user_by_email(session=session, email=email)
    if user and user.is_active:
        token = generate_password_reset_token(user.id, user.hashed_password, user.email)
        email_data = generate_reset_password_email(
            email_to=user.email, email=user.email, token=token
        )
        try:
            send_email(
                email_to=user.email,
                subject=email_data.subject,
                html_content=email_data.html_content,
            )
        except Exception:
            logger.warning("Password recovery email delivery failed")
    return Message(
        message="If that email is registered, we sent a password recovery link"
    )


@router.post("/reset-password/", dependencies=[Depends(limit_auth(12))])
def reset_password(session: SessionDep, body: NewPassword) -> Message:
    """
    Reset password
    """
    claims = verify_password_reset_token(token=body.token)
    if claims is None:
        raise HTTPException(400, "Invalid token")
    user_id, stamp, email = claims
    user = session.exec(
        select(User).where(User.id == user_id).with_for_update()
    ).first()
    if (
        not user
        or not user.is_active
        or user.email != email
        or not security.matches_credential(stamp, user.hashed_password)
    ):
        raise HTTPException(400, "Invalid token")
    user_in_update = UserUpdate(password=body.new_password)
    crud.update_user(
        session=session,
        db_user=user,
        user_in=user_in_update,
    )
    return Message(message="Password updated successfully")


@router.post(
    "/password-recovery-html-content/{email}",
    dependencies=[Depends(get_current_active_superuser)],
    response_class=HTMLResponse,
)
def recover_password_html_content(email: str, session: SessionDep) -> Any:
    """
    HTML Content for Password Recovery
    """
    if settings.FASTAPI_ENV != "development":
        raise HTTPException(404, "Not found")
    user = crud.get_user_by_email(session=session, email=email)

    if not user:
        raise HTTPException(
            status_code=404,
            detail="The user with this username does not exist in the system.",
        )
    password_reset_token = generate_password_reset_token(
        user.id, user.hashed_password, user.email
    )
    email_data = generate_reset_password_email(
        email_to=user.email, email=email, token=password_reset_token
    )

    return HTMLResponse(
        content=email_data.html_content, headers={"subject:": email_data.subject}
    )
