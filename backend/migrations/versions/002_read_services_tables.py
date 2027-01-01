"""read services tables (connectors, market_watchlist, backtest_experiments)

Revision ID: 002_read_services
Revises: 001_initial
Create Date: 2027-01-01 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '002_read_services'
down_revision: Union[str, None] = '001_initial'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. connectors
    op.create_table(
        'connectors',
        sa.Column('id', sa.String(length=64), nullable=False),
        sa.Column('name', sa.String(length=256), nullable=False),
        sa.Column('institution', sa.String(length=128), nullable=False),
        sa.Column('status', sa.String(length=64), nullable=False, server_default='Connected'),
        sa.Column('connector_type', sa.String(length=64), nullable=False, server_default='REST API'),
        sa.Column('last_synced', sa.String(length=64), nullable=False, server_default='Never'),
        sa.Column('accounts_linked', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('has_anomaly', sa.Boolean(), nullable=False, server_default='false'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )

    # 2. market_watchlist
    op.create_table(
        'market_watchlist',
        sa.Column('symbol', sa.String(length=32), nullable=False),
        sa.Column('name', sa.String(length=256), nullable=False),
        sa.Column('price', sa.Numeric(precision=18, scale=6), nullable=False, server_default='0.0'),
        sa.Column('change_pct', sa.Numeric(precision=10, scale=4), nullable=False, server_default='0.0'),
        sa.Column('currency', sa.String(length=16), nullable=False, server_default='USD'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('symbol'),
    )

    # 3. backtest_experiments
    op.create_table(
        'backtest_experiments',
        sa.Column('id', sa.String(length=64), nullable=False),
        sa.Column('strategy_id', sa.String(length=64), nullable=False),
        sa.Column('strategy_name', sa.String(length=256), nullable=False),
        sa.Column('symbol', sa.String(length=32), nullable=False),
        sa.Column('benchmark', sa.String(length=128), nullable=False, server_default='S&P 500 (SPX)'),
        sa.Column('start_date', sa.String(length=16), nullable=False),
        sa.Column('end_date', sa.String(length=16), nullable=False),
        sa.Column('initial_capital', sa.Numeric(precision=18, scale=4), nullable=False, server_default='100000.0'),
        sa.Column('commission_bps', sa.Numeric(precision=10, scale=4), nullable=False, server_default='5.0'),
        sa.Column('slippage_bps', sa.Numeric(precision=10, scale=4), nullable=False, server_default='2.0'),
        sa.Column('metrics_json', sa.Text(), nullable=False, server_default='{}'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_backtest_experiments_strategy_id', 'backtest_experiments', ['strategy_id'])
    op.create_index('ix_backtest_experiments_symbol', 'backtest_experiments', ['symbol'])


def downgrade() -> None:
    op.drop_index('ix_backtest_experiments_symbol', table_name='backtest_experiments')
    op.drop_index('ix_backtest_experiments_strategy_id', table_name='backtest_experiments')
    op.drop_table('backtest_experiments')
    op.drop_table('market_watchlist')
    op.drop_table('connectors')
