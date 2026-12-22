"""Record directional equipment dependencies."""
import sqlalchemy as sa
from alembic import op

revision = "ab7012e4cf81"
down_revision = "f33fda11f5f5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_unique_constraint("uq_asset_org_id", "asset", ["organization_id", "id"])
    op.create_table(
        "assetdependency",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("source_id", sa.Uuid(), nullable=False),
        sa.Column("target_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("description", sa.String(500), nullable=False),
        sa.Column("evidence", sa.String(200)),
        sa.Column("synthetic", sa.Boolean(), nullable=False),
        sa.Column("created_by", sa.Uuid(), sa.ForeignKey("user.id", ondelete="SET NULL")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["organization_id", "source_id"], ["asset.organization_id", "asset.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id", "target_id"], ["asset.organization_id", "asset.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("organization_id", "source_id", "target_id", name="uq_dependency_pair"),
        sa.CheckConstraint("source_id <> target_id", name="ck_dependency_distinct"),
    )


def downgrade() -> None:
    op.drop_table("assetdependency")
    op.drop_constraint("uq_asset_org_id", "asset", type_="unique")
