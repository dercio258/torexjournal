import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PostHog } from 'posthog-node';

export interface ProductAnalyticsEventInput {
    distinctId: string;
    event: string;
    properties?: Record<string, any>;
}

@Injectable()
export class ProductAnalyticsService implements OnModuleDestroy {
    private readonly logger = new Logger(ProductAnalyticsService.name);
    private readonly client: PostHog | null = null;

    constructor(private readonly configService?: ConfigService) {
        const apiKey = String(
            this.configService?.get<string>('POSTHOG_API_KEY') ??
                process.env.POSTHOG_API_KEY ??
                '',
        ).trim();
        if (!apiKey) return;

        const host =
            String(
                this.configService?.get<string>('POSTHOG_HOST') ??
                    process.env.POSTHOG_HOST ??
                    'https://us.i.posthog.com',
            ).trim() || 'https://us.i.posthog.com';

        try {
            // Lazy-require only when POSTHOG_API_KEY is configured so unconfigured dev/tests stay fast
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const { PostHog: PostHogCtor } = require('posthog-node') as { PostHog: typeof PostHog };
            this.client = new PostHogCtor(apiKey, {
                host,
                flushAt: 10,
                flushInterval: 5000,
            });
            this.logger.log(`PostHog analytics initialized (${host})`);
        } catch (err: any) {
            this.logger.warn(`PostHog initialization skipped: ${err?.message || err}`);
            this.client = null;
        }
    }

    isEnabled(): boolean {
        return this.client !== null;
    }

    capture(input: ProductAnalyticsEventInput): void {
        if (!this.client || !input?.distinctId || !input?.event) return;
        try {
            this.client.capture({
                distinctId: String(input.distinctId),
                event: input.event,
                properties: input.properties || {},
            });
        } catch {
            // Never disrupt business flows on analytics errors
        }
    }

    identify(distinctId: string, properties?: Record<string, any>): void {
        if (!this.client || !distinctId) return;
        try {
            this.client.identify({
                distinctId: String(distinctId),
                properties: properties || {},
            });
        } catch {
            // Non-blocking
        }
    }

    async onModuleDestroy(): Promise<void> {
        if (!this.client) return;
        try {
            await this.client.shutdown();
        } catch {
            // Ignore shutdown flush errors
        }
    }
}
