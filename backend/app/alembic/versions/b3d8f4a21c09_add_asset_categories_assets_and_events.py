"""Add asset categories, assets, and asset events

Revision ID: b3d8f4a21c09
Revises: a7c9e2f14b01
Create Date: 2026-12-20 15:30:00.000000

"""
from alembic import op
import sqlalchemy as sa
import sqlmodel.sql.sqltypes


# revision identifiers, used by Alembic.
revision = 'b3d8f4a21c09'
down_revision = 'a7c9e2f14b01'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'assetcategory',
        sa.Column('name', sqlmodel.sql.sqltypes.AutoString(length=100), nullable=False),
        sa.Column('code', sqlmodel.sql.sqltypes.AutoString(length=40), nullable=False),
        sa.Column('description', sqlmodel.sql.sqltypes.AutoString(length=300), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('organization_id', 'code', name='uq_asset_category_org_code'),
    )
    op.create_index(op.f('ix_assetcategory_organization_id'), 'assetcategory', ['organization_id'], unique=False)

    op.create_table(
        'asset',
        sa.Column('asset_code', sqlmodel.sql.sqltypes.AutoString(length=60), nullable=False),
        sa.Column('name', sqlmodel.sql.sqltypes.AutoString(length=160), nullable=False),
        sa.Column('description', sqlmodel.sql.sqltypes.AutoString(length=1000), nullable=True),
        sa.Column('category_id', sa.Uuid(), nullable=True),
        sa.Column('manufacturer', sqlmodel.sql.sqltypes.AutoString(length=120), nullable=True),
        sa.Column('model', sqlmodel.sql.sqltypes.AutoString(length=120), nullable=True),
        sa.Column('serial_number', sqlmodel.sql.sqltypes.AutoString(length=120), nullable=True),
        sa.Column('site_id', sa.Uuid(), nullable=True),
        sa.Column('department_id', sa.Uuid(), nullable=True),
        sa.Column('custodian_user_id', sa.Uuid(), nullable=True),
        sa.Column('acquisition_date', sa.DateTime(timezone=True), nullable=True),
        sa.Column('installation_date', sa.DateTime(timezone=True), nullable=True),
        sa.Column('purchase_cost', sa.Float(), nullable=True),
        sa.Column('currency', sqlmodel.sql.sqltypes.AutoString(length=10), nullable=False),
        sa.Column('warranty_expiry', sa.DateTime(timezone=True), nullable=True),
        sa.Column('criticality', sqlmodel.sql.sqltypes.AutoString(length=24), nullable=False),
        sa.Column('status', sqlmodel.sql.sqltypes.AutoString(length=24), nullable=False),
        sa.Column('photo_url', sqlmodel.sql.sqltypes.AutoString(length=500), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('created_by_user_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['category_id'], ['assetcategory.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['user.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['custodian_user_id'], ['user.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['department_id'], ['department.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['site_id'], ['site.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('organization_id', 'asset_code', name='uq_asset_org_code'),
    )
    op.create_index(op.f('ix_asset_category_id'), 'asset', ['category_id'], unique=False)
    op.create_index(op.f('ix_asset_custodian_user_id'), 'asset', ['custodian_user_id'], unique=False)
    op.create_index(op.f('ix_asset_department_id'), 'asset', ['department_id'], unique=False)
    op.create_index(op.f('ix_asset_organization_id'), 'asset', ['organization_id'], unique=False)
    op.create_index(op.f('ix_asset_site_id'), 'asset', ['site_id'], unique=False)

    op.create_table(
        'assetevent',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('asset_id', sa.Uuid(), nullable=False),
        sa.Column('actor_user_id', sa.Uuid(), nullable=False),
        sa.Column('event_type', sqlmodel.sql.sqltypes.AutoString(length=32), nullable=False),
        sa.Column('summary', sqlmodel.sql.sqltypes.AutoString(length=500), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['actor_user_id'], ['user.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['asset_id'], ['asset.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_assetevent_asset_id'), 'assetevent', ['asset_id'], unique=False)
    op.create_index(op.f('ix_assetevent_organization_id'), 'assetevent', ['organization_id'], unique=False)


def downgrade():
    op.drop_index(op.f('ix_assetevent_organization_id'), table_name='assetevent')
    op.drop_index(op.f('ix_assetevent_asset_id'), table_name='assetevent')
    op.drop_table('assetevent')

    op.drop_index(op.f('ix_asset_site_id'), table_name='asset')
    op.drop_index(op.f('ix_asset_organization_id'), table_name='asset')
    op.drop_index(op.f('ix_asset_department_id'), table_name='asset')
    op.drop_index(op.f('ix_asset_custodian_user_id'), table_name='asset')
    op.drop_index(op.f('ix_asset_category_id'), table_name='asset')
    op.drop_table('asset')

    op.drop_index(op.f('ix_assetcategory_organization_id'), table_name='assetcategory')
    op.drop_table('assetcategory')
