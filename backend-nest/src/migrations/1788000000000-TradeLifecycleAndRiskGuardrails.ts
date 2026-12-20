import { MigrationInterface, QueryRunner } from 'typeorm';

export class TradeLifecycleAndRiskGuardrails1788000000000 implements MigrationInterface {
    name = 'TradeLifecycleAndRiskGuardrails1788000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        const statements = [
            // Accounts: daily drawdown anchor, high-water mark, drawdown mode & timezone
            `ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "day_start_balance" numeric(15,2)`,
            `ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "day_start_equity" numeric(15,2)`,
            `ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "day_start_date" varchar(16)`,
            `ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "day_reset_timezone" varchar(64) NOT NULL DEFAULT 'UTC'`,
            `ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "high_water_mark_equity" numeric(15,2)`,
            `ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "drawdown_mode" varchar(24) NOT NULL DEFAULT 'STATIC'`,

            // Positions: initial SL/TP/volume, balance snapshot, real-time MFE/MAE & modification timeline
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "initial_sl" numeric(18,5)`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "initial_tp" numeric(18,5)`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "initial_volume" numeric(18,4)`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "balance_at_open" numeric(15,2)`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "equity_at_open" numeric(15,2)`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "mfe" numeric(18,2)`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "mae" numeric(18,2)`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "mfe_price" numeric(18,5)`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "mae_price" numeric(18,5)`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "modifications" jsonb`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "symbol_specs" jsonb`,
            `ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "no_sl_alerted_at" TIMESTAMP`,

            // Trades: initial SL/TP, closeReason, orderType, planned risk, R-multiple & execution telemetry
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "initial_sl" numeric(18,5)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "initial_tp" numeric(18,5)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "close_reason" varchar(32)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "order_type" varchar(32)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "balance_at_open" numeric(15,2)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "planned_risk_usd" numeric(18,2)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "planned_risk_pct" numeric(10,4)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "r_multiple" numeric(10,3)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "spread_at_open" numeric(12,4)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "slippage_pips" numeric(12,4)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "trend_alignment" varchar(24)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "volatility_regime" varchar(24)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "atr_at_open" numeric(18,5)`,
            `ALTER TABLE "trades" ADD COLUMN IF NOT EXISTS "sl_to_atr_ratio" numeric(10,3)`,
        ];

        for (const sql of statements) {
            await queryRunner.query(sql);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const statements = [
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "sl_to_atr_ratio"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "atr_at_open"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "volatility_regime"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "trend_alignment"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "slippage_pips"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "spread_at_open"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "r_multiple"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "planned_risk_pct"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "planned_risk_usd"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "balance_at_open"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "order_type"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "close_reason"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "initial_tp"`,
            `ALTER TABLE "trades" DROP COLUMN IF EXISTS "initial_sl"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "no_sl_alerted_at"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "symbol_specs"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "modifications"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "mae_price"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "mfe_price"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "mae"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "mfe"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "equity_at_open"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "balance_at_open"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "initial_volume"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "initial_tp"`,
            `ALTER TABLE "positions" DROP COLUMN IF EXISTS "initial_sl"`,
            `ALTER TABLE "accounts" DROP COLUMN IF EXISTS "drawdown_mode"`,
            `ALTER TABLE "accounts" DROP COLUMN IF EXISTS "high_water_mark_equity"`,
            `ALTER TABLE "accounts" DROP COLUMN IF EXISTS "day_reset_timezone"`,
            `ALTER TABLE "accounts" DROP COLUMN IF EXISTS "day_start_date"`,
            `ALTER TABLE "accounts" DROP COLUMN IF EXISTS "day_start_equity"`,
            `ALTER TABLE "accounts" DROP COLUMN IF EXISTS "day_start_balance"`,
        ];

        for (const sql of statements) {
            await queryRunner.query(sql);
        }
    }
}
