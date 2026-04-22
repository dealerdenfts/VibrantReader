import type { LibraryItem, VolumeId, DatabaseService as IDatabaseService } from '../../types/models';

export class WorkerDatabase implements IDatabaseService {
    private worker: Worker;
    private messageIdCounter = 0;
    private resolvers = new Map<number, { resolve: Function; reject: Function }>();

    constructor() {
        this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = this.handleMessage.bind(this);
    }

    private handleMessage(event: MessageEvent) {
        const { id, error, result } = event.data;
        const resolver = this.resolvers.get(id);
        if (!resolver) return;

        if (error) {
            resolver.reject(new Error(error));
        } else {
            resolver.resolve(result);
        }
        this.resolvers.delete(id);
    }

    private exec<T>(action: string, payload?: any): Promise<T> {
        return new Promise((resolve, reject) => {
            const id = ++this.messageIdCounter;
            this.resolvers.set(id, { resolve, reject });
            this.worker.postMessage({ id, action, payload });
        });
    }

    // =========== LIFECYCLE ===========

    async init(): Promise<void> {
        await this.exec('init');
    }

    // =========== READ OPERATIONS ===========

    async getSeries(): Promise<any[]> {
        return this.exec<any[]>('getSeries');
    }

    async getSeriesById(seriesId: string): Promise<any | null> {
        return this.exec<any | null>('getSeriesById', { seriesId });
    }

    async getAllVolumes(): Promise<any[]> {
        return this.exec<any[]>('getAllVolumes');
    }

    async getVolumesBySeriesId(seriesId: string): Promise<any[]> {
        return this.exec<any[]>('getVolumesBySeriesId', { seriesId });
    }

    async getVolumeByFilePath(filePath: string): Promise<any | null> {
        return this.exec<any | null>('getVolumeByFilePath', { filePath });
    }

    async searchVolumes(tags: string[]): Promise<LibraryItem[]> {
        return this.exec<LibraryItem[]>('searchVolumes', { tags });
    }

    async getVolumeCount(): Promise<number> {
        return this.exec<number>('getVolumeCount');
    }

    async getCurrentlyReadingVolumes(): Promise<any[]> {
        return this.exec<any[]>('getCurrentlyReadingVolumes');
    }

    async getLastReadVolume(): Promise<any | null> {
        return this.exec<any | null>('getLastReadVolume');
    }

    // =========== WRITE OPERATIONS ===========

    async upsertSeries(seriesId: string, title: string): Promise<void> {
        return this.exec<void>('upsertSeries', { seriesId, title });
    }

    async upsertVolume(params: {
        volumeId: string;
        seriesId: string;
        type: string;
        title: string;
        volumeNumber: number | null;
        sortOrder: number;
        filePath: string;
    }): Promise<void> {
        return this.exec<void>('upsertVolume', params);
    }

    async updateCoverThumb(volumeId: string, coverThumb: Uint8Array): Promise<void> {
        return this.exec<void>('updateCoverThumb', { volumeId, coverThumb });
    }

    async insertTags(volumeId: string, tags: string[]): Promise<void> {
        return this.exec<void>('insertTags', { volumeId, tags });
    }

    async updateProgress(volumeId: VolumeId, pageIndex: number, totalPages?: number): Promise<void> {
        return this.exec<void>('updateProgress', { volumeId, pageIndex, totalPages });
    }

    async deleteVolume(volumeId: string): Promise<void> {
        return this.exec<void>('deleteVolume', { volumeId });
    }

    async deleteSeries(seriesId: string): Promise<void> {
        return this.exec<void>('deleteSeries', { seriesId });
    }

    async clearAll(): Promise<void> {
        return this.exec<void>('clearAll');
    }
}

export const dbService = new WorkerDatabase();
