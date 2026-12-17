
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { Mt5Service } from './mt5.service';
import { ImportMethod } from './import-log.entity';
import { Mt5DataDto } from './dto/mt5-data.dto';

@Processor('mt5-data', { concurrency: 5 })
export class Mt5Processor extends WorkerHost {
    private readonly logger = new Logger(Mt5Processor.name);

    constructor(private readonly mt5Service: Mt5Service) {
        super();
    }

    async process(job: Job<any>): Promise<any> {
        switch (job.name) {
            case 'sync-data':
                return this.handleSyncData(job);
            case 'save-history':
                return this.handleSaveHistory(job);
            case 'save-history-deal':
                return this.handleSaveHistoryDeal(job);
            case 'save-tick':
                return this.handleSaveTick(job);
            default:
                this.logger.warn(`Unknown mt5-data job name "${job.name}" (id=${job.id})`);
                return;
        }
    }

    async handleSyncData(job: Job<Mt5DataDto>) {
        this.logger.debug(`Processing sync-data job for MT5 ID: ${job.data.mt5_id}, attempt: ${job.attemptsMade + 1}`);
        try {
            await this.mt5Service.syncData(job.data);
            this.logger.debug(`Sync-data job completed for MT5 ID: ${job.data.mt5_id}`);
        } catch (error) {
            this.logger.error(`Failed to process sync-data job: ${error.message}`, error.stack);
            throw error; // Let Bull handle retries if configured
        }
    }

    async handleSaveHistory(job: Job<any>) {
        let trades: any[];
        let userId: string | undefined;
        let accountId: string | undefined;

        if (Array.isArray(job.data)) {
            trades = job.data;
        } else {
            trades = job.data.trades;
            userId = job.data.userId;
            accountId = job.data.accountId;
        }

        this.logger.debug(`Processing save-history job, trades: ${trades.length}, userId: ${userId}, accountId: ${accountId}`);
        try {
            const result = await this.mt5Service.saveHistory(trades, ImportMethod.EA, userId, accountId);
            this.logger.debug(`Save-history job completed. Saved: ${result.count}`);
        } catch (error) {
            this.logger.error(`Failed to process save-history job: ${error.message}`, error.stack);
            throw error;
        }
    }

    async handleSaveHistoryDeal(job: Job<any>) {
        // job.data contains { mt5_id, deal: { ticket, ... } }
        try {
            await this.mt5Service.saveHistoryDeal(job.data);
        } catch (error) {
            this.logger.error(`Failed to save history deal: ${error.message}`);
            // Don't throw if duplicate to avoid retry loop on known error
        }
    }

    async handleSaveTick(job: Job<any>) {
        try {
            await this.mt5Service.saveTick(job.data);
        } catch (error) {
            // Silent fail for ticks preferably
        }
    }
}
