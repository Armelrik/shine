declare module "pg" {
  export class Pool {
    constructor(config: { connectionString: string; ssl?: { rejectUnauthorized?: boolean }; max?: number });
    query(text: string): Promise<{ rows: Record<string, unknown>[] }>;
    end(): Promise<void>;
  }
}
