"""Add compliance requirements, asset documents, and document versions

Revision ID: d9a2b7c41e03
Revises: c5f1a9e38d12
Create Date: 2026-12-20 16:40:00.000000

"""
from alembic import op
import sqlalchemy as sa
import sqlmodel.sql.sqltypes


# revision identifiers, used by Alembic.
revision = 'd9a2b7c41e03'
down_revision = 'c5f1a9e38d12'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'compliancerequirement',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('asset_id', sa.Uuid(), nullable=True),
        sa.Column('category_id', sa.Uuid(), nullable=True),
        sa.Column('requirement_type', sqlmodel.sql.sqltypes.AutoString(length=40), nullable=False),
        sa.Column('title', sqlmodel.sql.sqltypes.AutoString(length=160), nullable=False),
        sa.Column('description', sqlmodel.sql.sqltypes.AutoString(length=500), nullable=True),
        sa.Column('is_mandatory', sa.Boolean(), nullable=False),
        sa.Column('is_applicable', sa.Boolean(), nullable=False),
        sa.Column('warning_days', sa.Integer(), nullable=False),
        sa.Column('created_by_user_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['asset_id'], ['asset.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['category_id'], ['assetcategory.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['user.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_compliancerequirement_asset_id'), 'compliancerequirement', ['asset_id'], unique=False)
    op.create_index(op.f('ix_compliancerequirement_category_id'), 'compliancerequirement', ['category_id'], unique=False)
    op.create_index(op.f('ix_compliancerequirement_organization_id'), 'compliancerequirement', ['organization_id'], unique=False)

    op.create_table(
        'assetdocument',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('asset_id', sa.Uuid(), nullable=False),
        sa.Column('requirement_id', sa.Uuid(), nullable=True),
        sa.Column('title', sqlmodel.sql.sqltypes.AutoString(length=160), nullable=False),
        sa.Column('document_type', sqlmodel.sql.sqltypes.AutoString(length=40), nullable=False),
        sa.Column('description', sqlmodel.sql.sqltypes.AutoString(length=500), nullable=True),
        sa.Column('issuing_authority', sqlmodel.sql.sqltypes.AutoString(length=160), nullable=True),
        sa.Column('reference_number', sqlmodel.sql.sqltypes.AutoString(length=120), nullable=True),
        sa.Column('issue_date', sa.DateTime(timezone=True), nullable=True),
        sa.Column('expiry_date', sa.DateTime(timezone=True), nullable=True),
        sa.Column('verification_status', sqlmodel.sql.sqltypes.AutoString(length=24), nullable=False),
        sa.Column('verification_notes', sqlmodel.sql.sqltypes.AutoString(length=500), nullable=True),
        sa.Column('verified_by_user_id', sa.Uuid(), nullable=True),
        sa.Column('verified_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('current_version', sa.Integer(), nullable=False),
        sa.Column('is_archived', sa.Boolean(), nullable=False),
        sa.Column('created_by_user_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['asset_id'], ['asset.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['user.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['requirement_id'], ['compliancerequirement.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['verified_by_user_id'], ['user.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_assetdocument_asset_id'), 'assetdocument', ['asset_id'], unique=False)
    op.create_index(op.f('ix_assetdocument_organization_id'), 'assetdocument', ['organization_id'], unique=False)
    op.create_index(op.f('ix_assetdocument_requirement_id'), 'assetdocument', ['requirement_id'], unique=False)

    op.create_table(
        'documentversion',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('document_id', sa.Uuid(), nullable=False),
        sa.Column('version_number', sa.Integer(), nullable=False),
        sa.Column('storage_key', sqlmodel.sql.sqltypes.AutoString(length=500), nullable=False),
        sa.Column('original_filename', sqlmodel.sql.sqltypes.AutoString(length=255), nullable=False),
        sa.Column('mime_type', sqlmodel.sql.sqltypes.AutoString(length=120), nullable=False),
        sa.Column('size_bytes', sa.Integer(), nullable=False),
        sa.Column('uploaded_by_user_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['document_id'], ['assetdocument.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['uploaded_by_user_id'], ['user.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_documentversion_document_id'), 'documentversion', ['document_id'], unique=False)
    op.create_index(op.f('ix_documentversion_organization_id'), 'documentversion', ['organization_id'], unique=False)


def downgrade():
    op.drop_index(op.f('ix_documentversion_organization_id'), table_name='documentversion')
    op.drop_index(op.f('ix_documentversion_document_id'), table_name='documentversion')
    op.drop_table('documentversion')

    op.drop_index(op.f('ix_assetdocument_requirement_id'), table_name='assetdocument')
    op.drop_index(op.f('ix_assetdocument_organization_id'), table_name='assetdocument')
    op.drop_index(op.f('ix_assetdocument_asset_id'), table_name='assetdocument')
    op.drop_table('assetdocument')

    op.drop_index(op.f('ix_compliancerequirement_organization_id'), table_name='compliancerequirement')
    op.drop_index(op.f('ix_compliancerequirement_category_id'), table_name='compliancerequirement')
    op.drop_index(op.f('ix_compliancerequirement_asset_id'), table_name='compliancerequirement')
    op.drop_table('compliancerequirement')
