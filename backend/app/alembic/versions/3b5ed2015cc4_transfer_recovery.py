"""Keep original custodian and cancellation evidence for transfers."""

import sqlalchemy as sa
from alembic import op

revision = "3b5ed2015cc4"
down_revision = "ab7012e4cf81"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "assettransfer", sa.Column("from_custodian_user_id", sa.Uuid(), nullable=True)
    )
    op.add_column(
        "assettransfer",
        sa.Column(
            "custodian_snapshot_recorded",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.add_column(
        "assettransfer", sa.Column("cancellation_reason", sa.String(500), nullable=True)
    )
    op.add_column(
        "assettransfer",
        sa.Column("destination_custodian_requested", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("assettransfer", "destination_custodian_requested")
    op.drop_column("assettransfer", "cancellation_reason")
    op.drop_column("assettransfer", "custodian_snapshot_recorded")
    op.drop_column("assettransfer", "from_custodian_user_id")
