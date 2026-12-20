import re
import uuid
from datetime import UTC, datetime
from enum import StrEnum

from pydantic import EmailStr, field_validator
from sqlalchemy import Column, DateTime, UniqueConstraint
from sqlmodel import Field, Relationship, SQLModel

SLUG_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def get_datetime_utc() -> datetime:
    return datetime.now(UTC)


# Shared properties
class UserBase(SQLModel):
    email: EmailStr = Field(unique=True, index=True, max_length=255)
    is_active: bool = True
    is_superuser: bool = False
    full_name: str | None = Field(default=None, max_length=255)


# Properties to receive via API on creation
class UserCreate(UserBase):
    password: str = Field(min_length=8, max_length=128)


class UserRegister(SQLModel):
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)
    full_name: str | None = Field(default=None, max_length=255)


# Properties to receive via API on update, all are optional
class UserUpdate(SQLModel):
    email: EmailStr | None = Field(default=None, max_length=255)
    is_active: bool | None = None
    is_superuser: bool | None = None
    full_name: str | None = Field(default=None, max_length=255)
    password: str | None = Field(default=None, min_length=8, max_length=128)


class UserUpdateMe(SQLModel):
    full_name: str | None = Field(default=None, max_length=255)
    email: EmailStr | None = Field(default=None, max_length=255)


class UpdatePassword(SQLModel):
    current_password: str = Field(min_length=8, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


# Database model, database table inferred from class name
class User(UserBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    hashed_password: str
    created_at: datetime | None = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    items: list[Item] = Relationship(back_populates="owner", cascade_delete=True)


# Properties to return via API, id is always required
class UserPublic(UserBase):
    id: uuid.UUID
    created_at: datetime | None = None


class UsersPublic(SQLModel):
    data: list[UserPublic]
    count: int


# Shared properties
class ItemBase(SQLModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=255)


# Properties to receive on item creation
class ItemCreate(ItemBase):
    pass


# Properties to receive on item update
class ItemUpdate(SQLModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=255)


# Database model, database table inferred from class name
class Item(ItemBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    created_at: datetime | None = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    owner_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="CASCADE"
    )
    owner: User | None = Relationship(back_populates="items")


# Properties to return via API, id is always required
class ItemPublic(ItemBase):
    id: uuid.UUID
    owner_id: uuid.UUID
    created_at: datetime | None = None


class ItemsPublic(SQLModel):
    data: list[ItemPublic]
    count: int


# Generic message
class Message(SQLModel):
    message: str


# JSON payload containing access token
class Token(SQLModel):
    access_token: str
    token_type: str = "bearer"


# Contents of JWT token
class TokenPayload(SQLModel):
    sub: str | None = None


class NewPassword(SQLModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)


# ---------------------------------------------------------------------------
# Phase 1B — Organization & Access Management
# ---------------------------------------------------------------------------


class OrganizationRole(StrEnum):
    admin = "admin"
    asset_manager = "asset_manager"
    technician = "technician"
    department_manager = "department_manager"
    auditor = "auditor"


class OrganizationBase(SQLModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(
        min_length=2,
        max_length=80,
        unique=True,
        index=True,
    )
    description: str | None = Field(default=None, max_length=500)


class Organization(OrganizationBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    is_active: bool = Field(default=True, nullable=False)
    created_by_user_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="RESTRICT"
    )
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class OrganizationCreate(OrganizationBase):
    @field_validator("slug")
    @classmethod
    def _validate_slug(cls, value: str) -> str:
        if not SLUG_PATTERN.fullmatch(value):
            raise ValueError(
                "Slug must use lowercase letters, numbers, and single hyphens only"
            )
        return value


class OrganizationUpdate(SQLModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None


class OrganizationPublic(OrganizationBase):
    id: uuid.UUID
    is_active: bool
    created_by_user_id: uuid.UUID
    created_at: datetime
    updated_at: datetime


class OrganizationWithRolePublic(OrganizationPublic):
    role: OrganizationRole
    department_id: uuid.UUID | None = None
    membership_id: uuid.UUID


class OrganizationsWithRolePublic(SQLModel):
    data: list[OrganizationWithRolePublic]
    count: int


class SiteBase(SQLModel):
    name: str = Field(min_length=1, max_length=120)
    code: str = Field(min_length=1, max_length=40)
    address: str | None = Field(default=None, max_length=300)


class Site(SiteBase, table=True):
    __table_args__ = (
        UniqueConstraint("organization_id", "code", name="uq_site_org_code"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID = Field(
        foreign_key="organization.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    is_active: bool = Field(default=True, nullable=False)
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class SiteCreate(SiteBase):
    pass


class SiteUpdate(SQLModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    code: str | None = Field(default=None, min_length=1, max_length=40)
    address: str | None = Field(default=None, max_length=300)
    is_active: bool | None = None


class SitePublic(SiteBase):
    id: uuid.UUID
    organization_id: uuid.UUID
    is_active: bool
    created_at: datetime
    updated_at: datetime


class SitesPublic(SQLModel):
    data: list[SitePublic]
    count: int


class DepartmentBase(SQLModel):
    name: str = Field(min_length=1, max_length=120)
    code: str = Field(min_length=1, max_length=40)
    site_id: uuid.UUID | None = Field(default=None)


class Department(DepartmentBase, table=True):
    __table_args__ = (
        UniqueConstraint(
            "organization_id", "code", name="uq_department_org_code"
        ),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID = Field(
        foreign_key="organization.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    site_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="site.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    is_active: bool = Field(default=True, nullable=False)
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class DepartmentCreate(DepartmentBase):
    pass


class DepartmentUpdate(SQLModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    code: str | None = Field(default=None, min_length=1, max_length=40)
    site_id: uuid.UUID | None = None
    is_active: bool | None = None


class DepartmentPublic(DepartmentBase):
    id: uuid.UUID
    organization_id: uuid.UUID
    is_active: bool
    created_at: datetime
    updated_at: datetime


class DepartmentsPublic(SQLModel):
    data: list[DepartmentPublic]
    count: int


class OrganizationMember(SQLModel, table=True):
    __table_args__ = (
        UniqueConstraint(
            "organization_id", "user_id", name="uq_org_member_org_user"
        ),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID = Field(
        foreign_key="organization.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    user_id: uuid.UUID = Field(
        foreign_key="user.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    role: str = Field(
        default=OrganizationRole.auditor.value,
        max_length=32,
        nullable=False,
    )
    department_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="department.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    is_active: bool = Field(default=True, nullable=False)
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class OrganizationMemberCreate(SQLModel):
    email: EmailStr = Field(max_length=255)
    role: OrganizationRole = OrganizationRole.auditor
    department_id: uuid.UUID | None = None


class OrganizationMemberUpdate(SQLModel):
    role: OrganizationRole | None = None
    department_id: uuid.UUID | None = None
    is_active: bool | None = None


class OrganizationMemberPublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    user_id: uuid.UUID
    email: EmailStr
    full_name: str | None = None
    role: OrganizationRole
    department_id: uuid.UUID | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class OrganizationMembersPublic(SQLModel):
    data: list[OrganizationMemberPublic]
    count: int


# ---------------------------------------------------------------------------
# Phase 2 — Asset Registry & Living Digital Asset Passport
# ---------------------------------------------------------------------------


class AssetCriticality(StrEnum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


class AssetStatus(StrEnum):
    draft = "draft"
    active = "active"
    in_maintenance = "in_maintenance"
    retired = "retired"


class AssetEventType(StrEnum):
    registered = "registered"
    updated = "updated"
    archived = "archived"


class AssetCategoryBase(SQLModel):
    name: str = Field(min_length=1, max_length=100)
    code: str = Field(min_length=1, max_length=40)
    description: str | None = Field(default=None, max_length=300)


class AssetCategory(AssetCategoryBase, table=True):
    __table_args__ = (
        UniqueConstraint(
            "organization_id", "code", name="uq_asset_category_org_code"
        ),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID = Field(
        foreign_key="organization.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class AssetCategoryCreate(AssetCategoryBase):
    pass


class AssetCategoryPublic(AssetCategoryBase):
    id: uuid.UUID
    organization_id: uuid.UUID
    created_at: datetime
    updated_at: datetime


class AssetCategoriesPublic(SQLModel):
    data: list[AssetCategoryPublic]
    count: int


class AssetBase(SQLModel):
    asset_code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    category_id: uuid.UUID | None = Field(default=None)
    manufacturer: str | None = Field(default=None, max_length=120)
    model: str | None = Field(default=None, max_length=120)
    serial_number: str | None = Field(default=None, max_length=120)
    site_id: uuid.UUID | None = Field(default=None)
    department_id: uuid.UUID | None = Field(default=None)
    custodian_user_id: uuid.UUID | None = Field(default=None)
    acquisition_date: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    installation_date: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    purchase_cost: float | None = Field(default=None, ge=0)
    currency: str = Field(default="USD", min_length=3, max_length=10)
    warranty_expiry: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    criticality: str = Field(default=AssetCriticality.medium.value, max_length=24)
    status: str = Field(default=AssetStatus.active.value, max_length=24)
    photo_url: str | None = Field(default=None, max_length=500)


class Asset(AssetBase, table=True):
    __table_args__ = (
        UniqueConstraint(
            "organization_id", "asset_code", name="uq_asset_org_code"
        ),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID = Field(
        foreign_key="organization.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    category_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="assetcategory.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    site_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="site.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    department_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="department.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    custodian_user_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="user.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    created_by_user_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="RESTRICT"
    )
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class AssetCreate(SQLModel):
    asset_code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    category_id: uuid.UUID | None = None
    manufacturer: str | None = Field(default=None, max_length=120)
    model: str | None = Field(default=None, max_length=120)
    serial_number: str | None = Field(default=None, max_length=120)
    site_id: uuid.UUID | None = None
    department_id: uuid.UUID | None = None
    custodian_user_id: uuid.UUID | None = None
    acquisition_date: datetime | None = None
    installation_date: datetime | None = None
    purchase_cost: float | None = Field(default=None, ge=0)
    currency: str = Field(default="USD", min_length=3, max_length=10)
    warranty_expiry: datetime | None = None
    criticality: AssetCriticality = AssetCriticality.medium
    status: AssetStatus = AssetStatus.active
    photo_url: str | None = Field(default=None, max_length=500)


class AssetUpdate(SQLModel):
    asset_code: str | None = Field(default=None, min_length=1, max_length=60)
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    category_id: uuid.UUID | None = None
    manufacturer: str | None = Field(default=None, max_length=120)
    model: str | None = Field(default=None, max_length=120)
    serial_number: str | None = Field(default=None, max_length=120)
    site_id: uuid.UUID | None = None
    department_id: uuid.UUID | None = None
    custodian_user_id: uuid.UUID | None = None
    acquisition_date: datetime | None = None
    installation_date: datetime | None = None
    purchase_cost: float | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, min_length=3, max_length=10)
    warranty_expiry: datetime | None = None
    criticality: AssetCriticality | None = None
    status: AssetStatus | None = None
    photo_url: str | None = Field(default=None, max_length=500)


class AssetPublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_code: str
    name: str
    description: str | None = None
    category_id: uuid.UUID | None = None
    manufacturer: str | None = None
    model: str | None = None
    serial_number: str | None = None
    site_id: uuid.UUID | None = None
    department_id: uuid.UUID | None = None
    custodian_user_id: uuid.UUID | None = None
    acquisition_date: datetime | None = None
    installation_date: datetime | None = None
    purchase_cost: float | None = None
    currency: str
    warranty_expiry: datetime | None = None
    criticality: AssetCriticality
    status: AssetStatus
    photo_url: str | None = None
    created_by_user_id: uuid.UUID
    created_at: datetime
    updated_at: datetime


class AssetSummaryPublic(SQLModel):
    total: int
    active: int
    in_maintenance: int
    retired: int
    draft: int


class AssetsPublic(SQLModel):
    data: list[AssetPublic]
    count: int
    summary: AssetSummaryPublic


class AssetEvent(SQLModel, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID = Field(
        foreign_key="organization.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    asset_id: uuid.UUID = Field(
        foreign_key="asset.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    actor_user_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="RESTRICT"
    )
    event_type: str = Field(max_length=32, nullable=False)
    summary: str = Field(max_length=500, nullable=False)
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class AssetEventPublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID
    actor_user_id: uuid.UUID
    event_type: AssetEventType
    summary: str
    created_at: datetime


class AssetEventsPublic(SQLModel):
    data: list[AssetEventPublic]
    count: int
