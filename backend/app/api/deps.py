import uuid
from collections.abc import Callable, Generator
from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Path, status
from fastapi.security import OAuth2PasswordBearer
from jwt.exceptions import InvalidTokenError
from sqlmodel import Session, select

from app.core import security
from app.core.config import settings
from app.core.db import engine
from app.models import (
    Organization,
    OrganizationMember,
    OrganizationRole,
    User,
)

reusable_oauth2 = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/login/access-token"
)


def get_db() -> Generator[Session]:
    with Session(engine) as session:
        yield session


SessionDep = Annotated[Session, Depends(get_db)]
TokenDep = Annotated[str, Depends(reusable_oauth2)]


def get_current_user(session: SessionDep, token: TokenDep) -> User:
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[security.ALGORITHM],
            options={"require": ["exp", "sub", "purpose", "credential"]},
        )
        if payload["purpose"] != "access":
            raise InvalidTokenError
        user_id = uuid.UUID(payload["sub"])
    except InvalidTokenError, ValueError, TypeError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = session.get(User, user_id)
    if not user or not security.matches_credential(
        payload["credential"], user.hashed_password
    ):
        raise HTTPException(
            401, "Could not validate credentials", {"WWW-Authenticate": "Bearer"}
        )
    if not user.is_active:
        raise HTTPException(401, "Inactive user", {"WWW-Authenticate": "Bearer"})
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_current_active_superuser(current_user: CurrentUser) -> User:
    if not current_user.is_superuser:
        raise HTTPException(
            status_code=403, detail="The user doesn't have enough privileges"
        )
    return current_user


@dataclass(frozen=True)
class OrgContext:
    """Verified organization context derived strictly from authenticated membership."""

    organization: Organization
    membership: OrganizationMember
    role: OrganizationRole
    user: User


def get_verified_org_context(
    org_id: Annotated[uuid.UUID, Path(description="Organization UUID")],
    session: SessionDep,
    current_user: CurrentUser,
) -> OrgContext:
    """Resolve and verify active membership in the requested organization.

    Returns 404 when the organization does not exist, is inactive, or the
    caller is not an active member so tenant existence is never leaked.
    """
    org = session.get(Organization, org_id)
    if not org or not org.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found",
        )

    membership = session.exec(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == org_id,
            OrganizationMember.user_id == current_user.id,
            OrganizationMember.is_active.is_(True),  # type: ignore[attr-defined]
        )
    ).first()

    if not membership:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found",
        )

    return OrgContext(
        organization=org,
        membership=membership,
        role=OrganizationRole(membership.role),
        user=current_user,
    )


VerifiedOrgContext = Annotated[OrgContext, Depends(get_verified_org_context)]


def require_org_roles(
    *allowed_roles: OrganizationRole,
) -> Callable[[VerifiedOrgContext], OrgContext]:
    """Dependency factory enforcing organization-scoped RBAC on the backend."""
    allowed = set(allowed_roles)

    def _checker(ctx: VerifiedOrgContext) -> OrgContext:
        if ctx.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient organization permissions",
            )
        return ctx

    return _checker
