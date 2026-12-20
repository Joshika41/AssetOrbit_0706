"""Add organizations, sites, departments, and organization members

Revision ID: a7c9e2f14b01
Revises: fe56fa70289e
Create Date: 2026-12-20 14:35:00.000000

"""
from alembic import op
import sqlalchemy as sa
import sqlmodel.sql.sqltypes


# revision identifiers, used by Alembic.
revision = 'a7c9e2f14b01'
down_revision = 'fe56fa70289e'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'organization',
        sa.Column('name', sqlmodel.sql.sqltypes.AutoString(length=120), nullable=False),
        sa.Column('slug', sqlmodel.sql.sqltypes.AutoString(length=80), nullable=False),
        sa.Column('description', sqlmodel.sql.sqltypes.AutoString(length=500), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('created_by_user_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['user.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_organization_slug'), 'organization', ['slug'], unique=True)

    op.create_table(
        'site',
        sa.Column('name', sqlmodel.sql.sqltypes.AutoString(length=120), nullable=False),
        sa.Column('code', sqlmodel.sql.sqltypes.AutoString(length=40), nullable=False),
        sa.Column('address', sqlmodel.sql.sqltypes.AutoString(length=300), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('organization_id', 'code', name='uq_site_org_code'),
    )
    op.create_index(op.f('ix_site_organization_id'), 'site', ['organization_id'], unique=False)

    op.create_table(
        'department',
        sa.Column('name', sqlmodel.sql.sqltypes.AutoString(length=120), nullable=False),
        sa.Column('code', sqlmodel.sql.sqltypes.AutoString(length=40), nullable=False),
        sa.Column('site_id', sa.Uuid(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['site_id'], ['site.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('organization_id', 'code', name='uq_department_org_code'),
    )
    op.create_index(op.f('ix_department_organization_id'), 'department', ['organization_id'], unique=False)
    op.create_index(op.f('ix_department_site_id'), 'department', ['site_id'], unique=False)

    op.create_table(
        'organizationmember',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('role', sqlmodel.sql.sqltypes.AutoString(length=32), nullable=False),
        sa.Column('department_id', sa.Uuid(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['department_id'], ['department.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['user.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('organization_id', 'user_id', name='uq_org_member_org_user'),
    )
    op.create_index(op.f('ix_organizationmember_department_id'), 'organizationmember', ['department_id'], unique=False)
    op.create_index(op.f('ix_organizationmember_organization_id'), 'organizationmember', ['organization_id'], unique=False)
    op.create_index(op.f('ix_organizationmember_user_id'), 'organizationmember', ['user_id'], unique=False)


def downgrade():
    op.drop_index(op.f('ix_organizationmember_user_id'), table_name='organizationmember')
    op.drop_index(op.f('ix_organizationmember_organization_id'), table_name='organizationmember')
    op.drop_index(op.f('ix_organizationmember_department_id'), table_name='organizationmember')
    op.drop_table('organizationmember')

    op.drop_index(op.f('ix_department_site_id'), table_name='department')
    op.drop_index(op.f('ix_department_organization_id'), table_name='department')
    op.drop_table('department')

    op.drop_index(op.f('ix_site_organization_id'), table_name='site')
    op.drop_table('site')

    op.drop_index(op.f('ix_organization_slug'), table_name='organization')
    op.drop_table('organization')
