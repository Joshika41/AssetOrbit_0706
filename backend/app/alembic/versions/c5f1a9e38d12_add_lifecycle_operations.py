"""Add Phase 3 lifecycle operations tables

Revision ID: c5f1a9e38d12
Revises: b3d8f4a21c09
Create Date: 2026-12-20 16:15:00.000000

"""
from alembic import op
import sqlalchemy as sa
import sqlmodel.sql.sqltypes


# revision identifiers, used by Alembic.
revision = 'c5f1a9e38d12'
down_revision = 'b3d8f4a21c09'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'preventiveschedule',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('asset_id', sa.Uuid(), nullable=False),
        sa.Column('title', sqlmodel.sql.sqltypes.AutoString(length=160), nullable=False),
        sa.Column('instructions', sqlmodel.sql.sqltypes.AutoString(length=1000), nullable=True),
        sa.Column('checklist_json', sqlmodel.sql.sqltypes.AutoString(length=4000), nullable=True),
        sa.Column('interval_unit', sqlmodel.sql.sqltypes.AutoString(length=24), nullable=False),
        sa.Column('interval_value', sa.Integer(), nullable=False),
        sa.Column('next_due_date', sa.DateTime(timezone=True), nullable=False),
        sa.Column('last_completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('assigned_to_user_id', sa.Uuid(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('created_by_user_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['asset_id'], ['asset.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['assigned_to_user_id'], ['user.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['user.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_preventiveschedule_asset_id'), 'preventiveschedule', ['asset_id'], unique=False)
    op.create_index(op.f('ix_preventiveschedule_assigned_to_user_id'), 'preventiveschedule', ['assigned_to_user_id'], unique=False)
    op.create_index(op.f('ix_preventiveschedule_organization_id'), 'preventiveschedule', ['organization_id'], unique=False)

    op.create_table(
        'maintenancerecord',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('asset_id', sa.Uuid(), nullable=False),
        sa.Column('schedule_id', sa.Uuid(), nullable=True),
        sa.Column('title', sqlmodel.sql.sqltypes.AutoString(length=160), nullable=False),
        sa.Column('status', sqlmodel.sql.sqltypes.AutoString(length=24), nullable=False),
        sa.Column('due_date', sa.DateTime(timezone=True), nullable=False),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('performed_by_user_id', sa.Uuid(), nullable=True),
        sa.Column('notes', sqlmodel.sql.sqltypes.AutoString(length=1000), nullable=True),
        sa.Column('expense_amount', sa.Float(), nullable=True),
        sa.Column('currency', sqlmodel.sql.sqltypes.AutoString(length=10), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['asset_id'], ['asset.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['performed_by_user_id'], ['user.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['schedule_id'], ['preventiveschedule.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_maintenancerecord_asset_id'), 'maintenancerecord', ['asset_id'], unique=False)
    op.create_index(op.f('ix_maintenancerecord_organization_id'), 'maintenancerecord', ['organization_id'], unique=False)
    op.create_index(op.f('ix_maintenancerecord_performed_by_user_id'), 'maintenancerecord', ['performed_by_user_id'], unique=False)
    op.create_index(op.f('ix_maintenancerecord_schedule_id'), 'maintenancerecord', ['schedule_id'], unique=False)

    op.create_table(
        'workorder',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('asset_id', sa.Uuid(), nullable=False),
        sa.Column('wo_number', sqlmodel.sql.sqltypes.AutoString(length=40), nullable=False),
        sa.Column('title', sqlmodel.sql.sqltypes.AutoString(length=160), nullable=False),
        sa.Column('description', sqlmodel.sql.sqltypes.AutoString(length=2000), nullable=False),
        sa.Column('priority', sqlmodel.sql.sqltypes.AutoString(length=24), nullable=False),
        sa.Column('status', sqlmodel.sql.sqltypes.AutoString(length=24), nullable=False),
        sa.Column('assigned_to_user_id', sa.Uuid(), nullable=True),
        sa.Column('due_date', sa.DateTime(timezone=True), nullable=True),
        sa.Column('sla_deadline', sa.DateTime(timezone=True), nullable=True),
        sa.Column('diagnosis', sqlmodel.sql.sqltypes.AutoString(length=1000), nullable=True),
        sa.Column('resolution_notes', sqlmodel.sql.sqltypes.AutoString(length=1000), nullable=True),
        sa.Column('expense_amount', sa.Float(), nullable=True),
        sa.Column('currency', sqlmodel.sql.sqltypes.AutoString(length=10), nullable=False),
        sa.Column('reopen_reason', sqlmodel.sql.sqltypes.AutoString(length=500), nullable=True),
        sa.Column('source_inspection_id', sa.Uuid(), nullable=True),
        sa.Column('created_by_user_id', sa.Uuid(), nullable=False),
        sa.Column('assigned_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('started_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('resolved_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('verified_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['asset_id'], ['asset.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['assigned_to_user_id'], ['user.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['user.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('organization_id', 'wo_number', name='uq_workorder_org_number'),
    )
    op.create_index(op.f('ix_workorder_asset_id'), 'workorder', ['asset_id'], unique=False)
    op.create_index(op.f('ix_workorder_assigned_to_user_id'), 'workorder', ['assigned_to_user_id'], unique=False)
    op.create_index(op.f('ix_workorder_organization_id'), 'workorder', ['organization_id'], unique=False)
    op.create_index(op.f('ix_workorder_source_inspection_id'), 'workorder', ['source_inspection_id'], unique=False)

    op.create_table(
        'inspection',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('asset_id', sa.Uuid(), nullable=False),
        sa.Column('title', sqlmodel.sql.sqltypes.AutoString(length=160), nullable=False),
        sa.Column('inspector_user_id', sa.Uuid(), nullable=True),
        sa.Column('status', sqlmodel.sql.sqltypes.AutoString(length=24), nullable=False),
        sa.Column('outcome', sqlmodel.sql.sqltypes.AutoString(length=24), nullable=True),
        sa.Column('checklist_json', sqlmodel.sql.sqltypes.AutoString(length=4000), nullable=True),
        sa.Column('findings', sqlmodel.sql.sqltypes.AutoString(length=1000), nullable=True),
        sa.Column('follow_up_notes', sqlmodel.sql.sqltypes.AutoString(length=1000), nullable=True),
        sa.Column('linked_work_order_id', sa.Uuid(), nullable=True),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_by_user_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['asset_id'], ['asset.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['user.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['inspector_user_id'], ['user.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['linked_work_order_id'], ['workorder.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_inspection_asset_id'), 'inspection', ['asset_id'], unique=False)
    op.create_index(op.f('ix_inspection_inspector_user_id'), 'inspection', ['inspector_user_id'], unique=False)
    op.create_index(op.f('ix_inspection_organization_id'), 'inspection', ['organization_id'], unique=False)

    op.create_table(
        'assettransfer',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('asset_id', sa.Uuid(), nullable=False),
        sa.Column('from_site_id', sa.Uuid(), nullable=True),
        sa.Column('from_department_id', sa.Uuid(), nullable=True),
        sa.Column('to_site_id', sa.Uuid(), nullable=True),
        sa.Column('to_department_id', sa.Uuid(), nullable=True),
        sa.Column('to_custodian_user_id', sa.Uuid(), nullable=True),
        sa.Column('reason', sqlmodel.sql.sqltypes.AutoString(length=500), nullable=False),
        sa.Column('status', sqlmodel.sql.sqltypes.AutoString(length=24), nullable=False),
        sa.Column('requested_by_user_id', sa.Uuid(), nullable=False),
        sa.Column('approved_by_user_id', sa.Uuid(), nullable=True),
        sa.Column('received_by_user_id', sa.Uuid(), nullable=True),
        sa.Column('approved_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['approved_by_user_id'], ['user.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['asset_id'], ['asset.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['from_department_id'], ['department.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['from_site_id'], ['site.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['organization_id'], ['organization.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['received_by_user_id'], ['user.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['requested_by_user_id'], ['user.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['to_custodian_user_id'], ['user.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['to_department_id'], ['department.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['to_site_id'], ['site.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_assettransfer_asset_id'), 'assettransfer', ['asset_id'], unique=False)
    op.create_index(op.f('ix_assettransfer_organization_id'), 'assettransfer', ['organization_id'], unique=False)


def downgrade():
    op.drop_index(op.f('ix_assettransfer_organization_id'), table_name='assettransfer')
    op.drop_index(op.f('ix_assettransfer_asset_id'), table_name='assettransfer')
    op.drop_table('assettransfer')

    op.drop_index(op.f('ix_inspection_organization_id'), table_name='inspection')
    op.drop_index(op.f('ix_inspection_inspector_user_id'), table_name='inspection')
    op.drop_index(op.f('ix_inspection_asset_id'), table_name='inspection')
    op.drop_table('inspection')

    op.drop_index(op.f('ix_workorder_source_inspection_id'), table_name='workorder')
    op.drop_index(op.f('ix_workorder_organization_id'), table_name='workorder')
    op.drop_index(op.f('ix_workorder_assigned_to_user_id'), table_name='workorder')
    op.drop_index(op.f('ix_workorder_asset_id'), table_name='workorder')
    op.drop_table('workorder')

    op.drop_index(op.f('ix_maintenancerecord_schedule_id'), table_name='maintenancerecord')
    op.drop_index(op.f('ix_maintenancerecord_performed_by_user_id'), table_name='maintenancerecord')
    op.drop_index(op.f('ix_maintenancerecord_organization_id'), table_name='maintenancerecord')
    op.drop_index(op.f('ix_maintenancerecord_asset_id'), table_name='maintenancerecord')
    op.drop_table('maintenancerecord')

    op.drop_index(op.f('ix_preventiveschedule_organization_id'), table_name='preventiveschedule')
    op.drop_index(op.f('ix_preventiveschedule_assigned_to_user_id'), table_name='preventiveschedule')
    op.drop_index(op.f('ix_preventiveschedule_asset_id'), table_name='preventiveschedule')
    op.drop_table('preventiveschedule')
