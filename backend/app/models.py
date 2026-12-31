import re
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from enum import StrEnum

from pydantic import AwareDatetime, EmailStr, field_validator
from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKeyConstraint,
    Numeric,
    UniqueConstraint,
)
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
    maintenance_completed = "maintenance_completed"
    work_order_created = "work_order_created"
    work_order_updated = "work_order_updated"
    inspection_completed = "inspection_completed"
    transfer_requested = "transfer_requested"
    transfer_approved = "transfer_approved"
    transfer_rejected = "transfer_rejected"
    transfer_completed = "transfer_completed"
    transfer_cancelled = "transfer_cancelled"
    document_uploaded = "document_uploaded"
    document_renewed = "document_renewed"
    document_verified = "document_verified"
    document_rejected = "document_rejected"
    photo_updated = "photo_updated"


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
        UniqueConstraint("organization_id", "id", name="uq_asset_org_id"),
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


class AssetDependency(SQLModel, table=True):
    __table_args__ = (
        ForeignKeyConstraint(
            ["organization_id", "source_id"],
            ["asset.organization_id", "asset.id"],
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["organization_id", "target_id"],
            ["asset.organization_id", "asset.id"],
            ondelete="CASCADE",
        ),
        UniqueConstraint(
            "organization_id", "source_id", "target_id", name="uq_dependency_pair"
        ),
        CheckConstraint("source_id <> target_id", name="ck_dependency_distinct"),
    )
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID
    source_id: uuid.UUID
    target_id: uuid.UUID
    kind: str = Field(max_length=32)
    description: str = Field(max_length=500)
    evidence: str | None = Field(default=None, max_length=200)
    synthetic: bool = False
    created_by: uuid.UUID | None = Field(
        default=None, foreign_key="user.id", ondelete="SET NULL"
    )
    created_at: datetime = Field(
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
    expected_updated_at: AwareDatetime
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


# ---------------------------------------------------------------------------
# Phase 3 — Lifecycle Operations (Preventive, Work Orders, Inspections, Transfers)
# ---------------------------------------------------------------------------


class PreventiveIntervalUnit(StrEnum):
    daily = "daily"
    weekly = "weekly"
    monthly = "monthly"
    custom_days = "custom_days"


class MaintenanceRecordStatus(StrEnum):
    scheduled = "scheduled"
    completed = "completed"
    cancelled = "cancelled"


class WorkOrderPriority(StrEnum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


class WorkOrderStatus(StrEnum):
    open = "open"
    in_progress = "in_progress"
    on_hold = "on_hold"
    resolved = "resolved"
    verified = "verified"


class InspectionStatus(StrEnum):
    scheduled = "scheduled"
    completed = "completed"


class InspectionOutcome(StrEnum):
    pass_ = "pass"
    fail = "fail"
    na = "na"


class TransferStatus(StrEnum):
    cancelled = "cancelled"
    pending = "pending"
    approved = "approved"
    rejected = "rejected"
    completed = "completed"


class PreventiveSchedule(SQLModel, table=True):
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
    title: str = Field(min_length=2, max_length=160)
    instructions: str | None = Field(default=None, max_length=1000)
    checklist_json: str | None = Field(default=None, max_length=4000)
    interval_unit: str = Field(
        default=PreventiveIntervalUnit.monthly.value, max_length=24
    )
    interval_value: int = Field(default=1, ge=1, le=3650)
    next_due_date: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False)
    )
    last_completed_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    assigned_to_user_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="user.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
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


class PreventiveScheduleCreate(SQLModel):
    asset_id: uuid.UUID
    title: str = Field(min_length=2, max_length=160)
    instructions: str | None = Field(default=None, max_length=1000)
    checklist_json: str | None = Field(default=None, max_length=4000)
    interval_unit: PreventiveIntervalUnit = PreventiveIntervalUnit.monthly
    interval_value: int = Field(default=1, ge=1, le=3650)
    next_due_date: datetime
    assigned_to_user_id: uuid.UUID | None = None


class PreventiveScheduleComplete(SQLModel):
    expected_due_date: AwareDatetime
    notes: str | None = Field(default=None, max_length=1000)
    expense_amount: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    currency: str | None = Field(default=None, min_length=3, max_length=10)


class PreventiveSchedulePublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID
    title: str
    instructions: str | None = None
    checklist_json: str | None = None
    interval_unit: PreventiveIntervalUnit
    interval_value: int
    next_due_date: datetime
    last_completed_at: datetime | None = None
    assigned_to_user_id: uuid.UUID | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class PreventiveSchedulesPublic(SQLModel):
    data: list[PreventiveSchedulePublic]
    count: int


class MaintenanceRecord(SQLModel, table=True):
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
    schedule_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="preventiveschedule.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    title: str = Field(min_length=2, max_length=160)
    status: str = Field(
        default=MaintenanceRecordStatus.scheduled.value, max_length=24
    )
    due_date: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False)
    )
    completed_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    performed_by_user_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="user.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    notes: str | None = Field(default=None, max_length=1000)
    expense_amount: float | None = Field(default=None, ge=0)
    currency: str = Field(default="USD", min_length=3, max_length=10)
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class MaintenanceRecordPublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID
    schedule_id: uuid.UUID | None = None
    title: str
    status: MaintenanceRecordStatus
    due_date: datetime
    completed_at: datetime | None = None
    performed_by_user_id: uuid.UUID | None = None
    notes: str | None = None
    expense_amount: float | None = None
    currency: str
    created_at: datetime
    updated_at: datetime


class MaintenanceRecordsPublic(SQLModel):
    data: list[MaintenanceRecordPublic]
    count: int


class WorkOrder(SQLModel, table=True):
    __table_args__ = (
        UniqueConstraint(
            "organization_id", "wo_number", name="uq_workorder_org_number"
        ),
    )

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
    wo_number: str = Field(min_length=2, max_length=40)
    title: str = Field(min_length=2, max_length=160)
    description: str = Field(min_length=2, max_length=2000)
    priority: str = Field(default=WorkOrderPriority.medium.value, max_length=24)
    status: str = Field(default=WorkOrderStatus.open.value, max_length=24)
    assigned_to_user_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="user.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    due_date: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    sla_deadline: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    diagnosis: str | None = Field(default=None, max_length=1000)
    resolution_notes: str | None = Field(default=None, max_length=1000)
    expense_amount: float | None = Field(default=None, ge=0)
    currency: str = Field(default="USD", min_length=3, max_length=10)
    reopen_reason: str | None = Field(default=None, max_length=500)
    source_inspection_id: uuid.UUID | None = Field(default=None, index=True)
    created_by_user_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="RESTRICT"
    )
    assigned_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    started_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    resolved_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    verified_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class WorkOrderCreate(SQLModel):
    asset_id: uuid.UUID
    title: str = Field(min_length=2, max_length=160)
    description: str = Field(min_length=2, max_length=2000)
    priority: WorkOrderPriority = WorkOrderPriority.medium
    assigned_to_user_id: uuid.UUID | None = None
    due_date: datetime | None = None
    sla_deadline: datetime | None = None


class WorkOrderUpdate(SQLModel):
    assigned_to_user_id: uuid.UUID | None = None
    priority: WorkOrderPriority | None = None
    status: WorkOrderStatus | None = None
    diagnosis: str | None = Field(default=None, max_length=1000)
    resolution_notes: str | None = Field(default=None, max_length=1000)
    expense_amount: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    currency: str | None = Field(default=None, min_length=3, max_length=10)
    reopen_reason: str | None = Field(default=None, max_length=500)


class WorkOrderPublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID
    wo_number: str
    assigned_to_name: str | None = None
    title: str
    description: str
    priority: WorkOrderPriority
    status: WorkOrderStatus
    assigned_to_user_id: uuid.UUID | None = None
    due_date: datetime | None = None
    sla_deadline: datetime | None = None
    diagnosis: str | None = None
    resolution_notes: str | None = None
    expense_amount: float | None = None
    currency: str
    reopen_reason: str | None = None
    source_inspection_id: uuid.UUID | None = None
    created_by_user_id: uuid.UUID
    assigned_at: datetime | None = None
    started_at: datetime | None = None
    resolved_at: datetime | None = None
    verified_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class WorkOrdersPublic(SQLModel):
    data: list[WorkOrderPublic]
    count: int


class Inspection(SQLModel, table=True):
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
    title: str = Field(min_length=2, max_length=160)
    inspector_user_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="user.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    status: str = Field(default=InspectionStatus.scheduled.value, max_length=24)
    outcome: str | None = Field(default=None, max_length=24)
    checklist_json: str | None = Field(default=None, max_length=4000)
    findings: str | None = Field(default=None, max_length=1000)
    follow_up_notes: str | None = Field(default=None, max_length=1000)
    linked_work_order_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="workorder.id",
        nullable=True,
        ondelete="SET NULL",
    )
    completed_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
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


class InspectionCreate(SQLModel):
    asset_id: uuid.UUID
    title: str = Field(min_length=2, max_length=160)
    inspector_user_id: uuid.UUID | None = None
    checklist_json: str | None = Field(default=None, max_length=4000)


class InspectionComplete(SQLModel):
    outcome: InspectionOutcome
    checklist_json: str | None = Field(default=None, max_length=4000)
    findings: str | None = Field(default=None, max_length=1000)
    follow_up_notes: str | None = Field(default=None, max_length=1000)


class InspectionPublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID
    title: str
    inspector_user_id: uuid.UUID | None = None
    status: InspectionStatus
    outcome: InspectionOutcome | None = None
    checklist_json: str | None = None
    findings: str | None = None
    follow_up_notes: str | None = None
    linked_work_order_id: uuid.UUID | None = None
    completed_at: datetime | None = None
    created_by_user_id: uuid.UUID
    created_at: datetime
    updated_at: datetime


class InspectionsPublic(SQLModel):
    data: list[InspectionPublic]
    count: int


class AssetTransfer(SQLModel, table=True):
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
    from_site_id: uuid.UUID | None = Field(
        default=None, foreign_key="site.id", nullable=True, ondelete="SET NULL"
    )
    from_department_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="department.id",
        nullable=True,
        ondelete="SET NULL",
    )
    from_custodian_user_id: uuid.UUID | None = None
    custodian_snapshot_recorded: bool = False
    destination_custodian_requested: bool = False
    to_site_id: uuid.UUID | None = Field(
        default=None, foreign_key="site.id", nullable=True, ondelete="SET NULL"
    )
    to_department_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="department.id",
        nullable=True,
        ondelete="SET NULL",
    )
    to_custodian_user_id: uuid.UUID | None = Field(
        default=None, foreign_key="user.id", nullable=True, ondelete="SET NULL"
    )
    reason: str = Field(min_length=2, max_length=500)
    cancellation_reason: str | None = Field(default=None, max_length=500)
    status: str = Field(default=TransferStatus.pending.value, max_length=24)
    requested_by_user_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="RESTRICT"
    )
    approved_by_user_id: uuid.UUID | None = Field(
        default=None, foreign_key="user.id", nullable=True, ondelete="SET NULL"
    )
    received_by_user_id: uuid.UUID | None = Field(
        default=None, foreign_key="user.id", nullable=True, ondelete="SET NULL"
    )
    approved_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    completed_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class AssetTransferCreate(SQLModel):
    asset_id: uuid.UUID
    to_site_id: uuid.UUID | None = None
    to_department_id: uuid.UUID | None = None
    to_custodian_user_id: uuid.UUID | None = None
    reason: str = Field(min_length=2, max_length=500)


class AssetTransferCancel(SQLModel):
    reason: str = Field(min_length=2, max_length=500)


class AssetTransferPublic(SQLModel):
    from_custodian_user_id: uuid.UUID | None = None
    cancellation_reason: str | None = None
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID
    from_site_id: uuid.UUID | None = None
    from_department_id: uuid.UUID | None = None
    to_site_id: uuid.UUID | None = None
    to_department_id: uuid.UUID | None = None
    to_custodian_user_id: uuid.UUID | None = None
    reason: str
    status: TransferStatus
    requested_by_user_id: uuid.UUID
    approved_by_user_id: uuid.UUID | None = None
    received_by_user_id: uuid.UUID | None = None
    approved_at: datetime | None = None
    completed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class AssetTransfersPublic(SQLModel):
    data: list[AssetTransferPublic]
    count: int


# ---------------------------------------------------------------------------
# Phase 4 — Compliance Management & Secure Document Vault
# ---------------------------------------------------------------------------


class RequirementType(StrEnum):
    safety_inspection = "safety_inspection"
    calibration = "calibration"
    operating_permit = "operating_permit"
    warranty = "warranty"
    insurance = "insurance"
    service_agreement = "service_agreement"
    commissioning = "commissioning"
    other = "other"


class ComplianceState(StrEnum):
    valid = "valid"
    expiring_soon = "expiring_soon"
    expired = "expired"
    missing = "missing"
    pending_verification = "pending_verification"
    rejected = "rejected"
    not_applicable = "not_applicable"


class DocumentVerificationStatus(StrEnum):
    pending = "pending"
    verified = "verified"
    rejected = "rejected"


class ComplianceRequirement(SQLModel, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID = Field(
        foreign_key="organization.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    asset_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="asset.id",
        nullable=True,
        index=True,
        ondelete="CASCADE",
    )
    category_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="assetcategory.id",
        nullable=True,
        index=True,
        ondelete="CASCADE",
    )
    requirement_type: str = Field(
        default=RequirementType.other.value, max_length=40
    )
    title: str = Field(min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=500)
    is_mandatory: bool = Field(default=True, nullable=False)
    is_applicable: bool = Field(default=True, nullable=False)
    warning_days: int = Field(default=30, ge=1, le=365)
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


class ComplianceRequirementCreate(SQLModel):
    asset_id: uuid.UUID | None = None
    category_id: uuid.UUID | None = None
    requirement_type: RequirementType = RequirementType.other
    title: str = Field(min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=500)
    is_mandatory: bool = True
    is_applicable: bool = True
    warning_days: int = Field(default=30, ge=1, le=365)


class ComplianceRequirementPublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID | None = None
    category_id: uuid.UUID | None = None
    requirement_type: RequirementType
    title: str
    description: str | None = None
    is_mandatory: bool
    is_applicable: bool
    warning_days: int
    created_at: datetime
    updated_at: datetime


class ComplianceRequirementsPublic(SQLModel):
    data: list[ComplianceRequirementPublic]
    count: int


class AssetDocument(SQLModel, table=True):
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
    requirement_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="compliancerequirement.id",
        nullable=True,
        index=True,
        ondelete="SET NULL",
    )
    title: str = Field(min_length=2, max_length=160)
    document_type: str = Field(
        default=RequirementType.other.value, max_length=40
    )
    description: str | None = Field(default=None, max_length=500)
    issuing_authority: str | None = Field(default=None, max_length=160)
    reference_number: str | None = Field(default=None, max_length=120)
    issue_date: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    expiry_date: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    verification_status: str = Field(
        default=DocumentVerificationStatus.pending.value, max_length=24
    )
    verification_notes: str | None = Field(default=None, max_length=500)
    verified_by_user_id: uuid.UUID | None = Field(
        default=None, foreign_key="user.id", nullable=True, ondelete="SET NULL"
    )
    verified_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    current_version: int = Field(default=1, ge=1)
    is_archived: bool = Field(default=False, nullable=False)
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


class DocumentVersion(SQLModel, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID = Field(
        foreign_key="organization.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    document_id: uuid.UUID = Field(
        foreign_key="assetdocument.id",
        nullable=False,
        index=True,
        ondelete="CASCADE",
    )
    version_number: int = Field(ge=1)
    storage_key: str = Field(max_length=500, nullable=False)
    original_filename: str = Field(max_length=255, nullable=False)
    mime_type: str = Field(max_length=120, nullable=False)
    size_bytes: int = Field(ge=0)
    uploaded_by_user_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="RESTRICT"
    )
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class DocumentVersionPublic(SQLModel):
    id: uuid.UUID
    document_id: uuid.UUID
    version_number: int
    original_filename: str
    mime_type: str
    size_bytes: int
    uploaded_by_user_id: uuid.UUID
    created_at: datetime


class AssetDocumentPublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID
    requirement_id: uuid.UUID | None = None
    title: str
    document_type: RequirementType
    description: str | None = None
    issuing_authority: str | None = None
    reference_number: str | None = None
    issue_date: datetime | None = None
    expiry_date: datetime | None = None
    verification_status: DocumentVerificationStatus
    verification_notes: str | None = None
    verified_by_user_id: uuid.UUID | None = None
    verified_at: datetime | None = None
    current_version: int
    computed_state: ComplianceState
    created_at: datetime
    updated_at: datetime


class AssetDocumentsPublic(SQLModel):
    data: list[AssetDocumentPublic]
    count: int


class DocumentVerifyRequest(SQLModel):
    status: DocumentVerificationStatus
    notes: str | None = Field(default=None, max_length=500)


class ComplianceEvaluationItem(SQLModel):
    requirement_id: uuid.UUID
    asset_id: uuid.UUID
    asset_code: str
    asset_name: str
    requirement_title: str
    requirement_type: RequirementType
    is_mandatory: bool
    state: ComplianceState
    document_id: uuid.UUID | None = None
    expiry_date: datetime | None = None


class ComplianceSummaryPublic(SQLModel):
    valid: int
    expiring_soon: int
    expired: int
    missing: int
    pending_verification: int
    rejected: int
    not_applicable: int


class ComplianceOverviewPublic(SQLModel):
    summary: ComplianceSummaryPublic
    items: list[ComplianceEvaluationItem]


# ---------------------------------------------------------------------------
# Phase 5 — Explainable Readiness Intelligence & Action Centre
# ---------------------------------------------------------------------------


class ReadinessState(StrEnum):
    ready = "ready"
    attention_required = "attention_required"
    not_ready = "not_ready"
    insufficient_evidence = "insufficient_evidence"
    not_applicable = "not_applicable"


class ReadinessFinding(SQLModel):
    record_type: str
    record_id: uuid.UUID
    asset_id: uuid.UUID
    asset_code: str
    asset_name: str
    asset_criticality: AssetCriticality
    severity: str  # "blocker" | "warning"
    title: str
    detail: str
    due_date: datetime | None = None
    recommended_action: str
    destination_route: str


class AssetReadinessPublic(SQLModel):
    asset_id: uuid.UUID
    asset_code: str
    asset_name: str
    lifecycle_status: AssetStatus
    criticality: AssetCriticality
    state: ReadinessState
    evaluated_at: datetime
    policy_version: str
    blockers: list[ReadinessFinding]
    warnings: list[ReadinessFinding]
    supporting_evidence: list[str]
    explanation: str


class ReadinessSummaryPublic(SQLModel):
    ready: int
    attention_required: int
    not_ready: int
    insufficient_evidence: int
    not_applicable: int


class OrganizationReadinessPublic(SQLModel):
    evaluated_at: datetime
    policy_version: str
    summary: ReadinessSummaryPublic
    assets: list[AssetReadinessPublic]


class ActionPriority(StrEnum):
    critical = "critical"
    high = "high"
    medium = "medium"
    low = "low"


class RecommendedAction(ReadinessFinding):
    priority: ActionPriority
    work_priority: WorkOrderPriority | None
    readiness: ReadinessState
    reason: str
    deadline_status: str
    direct: int
    indirect: int
    intervention: str | None


class ActionCentrePublic(SQLModel):
    evaluated_at: datetime
    policy_version: str
    blocker_count: int
    warning_count: int
    items: list[RecommendedAction]


# =============================================================================
# Phase 6 — Lifecycle Cost Intelligence & Repair-vs-Replace Scenarios
# =============================================================================


class AssetExpense(SQLModel, table=True):
    """Explicitly recorded other asset expense not tied to a MaintenanceRecord or WorkOrder."""

    __tablename__ = "asset_expense"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID = Field(
        foreign_key="organization.id", nullable=False, index=True, ondelete="CASCADE"
    )
    asset_id: uuid.UUID = Field(
        foreign_key="asset.id", nullable=False, index=True, ondelete="CASCADE"
    )
    expense_type: str = Field(default="other", max_length=60)
    description: str = Field(max_length=300)
    amount: Decimal = Field(sa_column=Column(Numeric(14, 2), nullable=False))
    currency: str = Field(default="USD", max_length=3)
    incurred_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    created_by_user_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="RESTRICT"
    )
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class AssetExpenseCreate(SQLModel):
    asset_id: uuid.UUID
    expense_type: str = Field(default="other", min_length=2, max_length=60)
    description: str = Field(min_length=2, max_length=300)
    amount: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    currency: str | None = Field(default=None, min_length=3, max_length=10)
    incurred_at: datetime | None = None


class AssetExpensePublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID
    expense_type: str
    description: str
    amount: Decimal
    currency: str
    incurred_at: datetime
    created_by_user_id: uuid.UUID
    created_at: datetime


class CostScenario(SQLModel, table=True):
    """Saved deterministic Repair-vs-Replace comparison scenario."""

    __tablename__ = "cost_scenario"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    organization_id: uuid.UUID = Field(
        foreign_key="organization.id", nullable=False, index=True, ondelete="CASCADE"
    )
    asset_id: uuid.UUID = Field(
        foreign_key="asset.id", nullable=False, index=True, ondelete="CASCADE"
    )
    name: str = Field(max_length=160)
    currency: str = Field(default="USD", max_length=3)
    analysis_period_years: int = Field(ge=1, le=30)
    immediate_repair_estimate: Decimal = Field(sa_column=Column(Numeric(14, 2), nullable=False))
    existing_annual_maintenance: Decimal = Field(sa_column=Column(Numeric(14, 2), nullable=False))
    replacement_quotation: Decimal = Field(sa_column=Column(Numeric(14, 2), nullable=False))
    replacement_annual_maintenance: Decimal = Field(sa_column=Column(Numeric(14, 2), nullable=False))
    installation_cost: Decimal = Field(default=Decimal("0.00"), sa_column=Column(Numeric(14, 2), nullable=False))
    disposal_proceeds: Decimal = Field(default=Decimal("0.00"), sa_column=Column(Numeric(14, 2), nullable=False))
    existing_downtime_cost: Decimal = Field(default=Decimal("0.00"), sa_column=Column(Numeric(14, 2), nullable=False))
    replacement_downtime_cost: Decimal = Field(default=Decimal("0.00"), sa_column=Column(Numeric(14, 2), nullable=False))
    retain_total_projected: Decimal = Field(sa_column=Column(Numeric(14, 2), nullable=False))
    replace_total_projected: Decimal = Field(sa_column=Column(Numeric(14, 2), nullable=False))
    projected_difference: Decimal = Field(sa_column=Column(Numeric(14, 2), nullable=False))
    favorable_option: str = Field(max_length=30)
    policy_version: str = Field(default="cost-scenario-v1", max_length=40)
    notes: str | None = Field(default=None, max_length=1000)
    created_by_user_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="RESTRICT"
    )
    created_at: datetime = Field(
        default_factory=get_datetime_utc,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class CostScenarioCompareRequest(SQLModel):
    asset_id: uuid.UUID
    name: str = Field(default="Repair vs Replace Scenario", min_length=2, max_length=160)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    analysis_period_years: int = Field(ge=1, le=30)
    immediate_repair_estimate: Decimal = Field(ge=0)
    existing_annual_maintenance: Decimal = Field(ge=0)
    replacement_quotation: Decimal = Field(ge=0)
    replacement_annual_maintenance: Decimal = Field(ge=0)
    installation_cost: Decimal = Field(default=Decimal("0.00"), ge=0)
    disposal_proceeds: Decimal = Field(default=Decimal("0.00"), ge=0)
    existing_downtime_cost: Decimal = Field(default=Decimal("0.00"), ge=0)
    replacement_downtime_cost: Decimal = Field(default=Decimal("0.00"), ge=0)
    notes: str | None = Field(default=None, max_length=1000)


class CostScenarioComparisonPublic(SQLModel):
    asset_id: uuid.UUID
    asset_code: str
    asset_name: str
    currency: str
    analysis_period_years: int
    retain_total_projected: Decimal
    replace_total_projected: Decimal
    projected_difference: Decimal
    favorable_option: str
    policy_version: str
    assumptions: list[str]
    limitations: list[str]
    explanation: str
    asset_age_years: float | None
    historical_repair_count: int
    historical_total_recorded: Decimal | None


class CostScenarioPublic(SQLModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID
    name: str
    currency: str
    analysis_period_years: int
    immediate_repair_estimate: Decimal
    existing_annual_maintenance: Decimal
    replacement_quotation: Decimal
    replacement_annual_maintenance: Decimal
    installation_cost: Decimal
    disposal_proceeds: Decimal
    existing_downtime_cost: Decimal
    replacement_downtime_cost: Decimal
    retain_total_projected: Decimal
    replace_total_projected: Decimal
    projected_difference: Decimal
    favorable_option: str
    policy_version: str
    notes: str | None
    created_by_user_id: uuid.UUID
    created_at: datetime


class AssetCostBreakdownPublic(SQLModel):
    asset_id: uuid.UUID
    asset_code: str
    asset_name: str
    currency: str
    acquisition_cost: Decimal | None
    preventive_maintenance_cost: Decimal
    corrective_repair_cost: Decimal
    other_expense_cost: Decimal
    total_recorded_ownership_cost: Decimal | None
    repair_frequency: int
    has_missing_cost_data: bool
    other_currencies: list[str] = Field(default_factory=list)


class MonthlyExpenditurePublic(SQLModel):
    month: str
    currency: str
    preventive_cost: Decimal
    corrective_cost: Decimal
    other_cost: Decimal
    total_cost: Decimal


class CurrencyTotalsPublic(SQLModel):
    currency: str
    acquisition_total: Decimal
    preventive_total: Decimal
    corrective_total: Decimal
    other_total: Decimal
    total_recorded_ownership: Decimal


class OrganizationCostSummaryPublic(SQLModel):
    currency_totals: list[CurrencyTotalsPublic]
    monthly_expenditure: list[MonthlyExpenditurePublic]
    highest_cost_assets: list[AssetCostBreakdownPublic]
    assets_with_missing_costs: int
