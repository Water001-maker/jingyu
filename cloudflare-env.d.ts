declare const __JINGYU_LOCAL_QWEN__: boolean;
declare const __JINGYU_LOCAL_DS__: boolean;
declare namespace Cloudflare {
  interface Env {
    JINGYU_VAULT?: string;
    JINGYU_COMPAT_BASES?: string;
    modelTransport?: {
      validate(baseUrl: string): Promise<void>;
      send(endpoint: string, options: {body:string,headers:Record<string,string>,signal:AbortSignal}): Promise<Response>;
    };
    JINGYU_MCP_CLIENTS?: string;
    JINGYU_MCP_ORIGIN?: string;
    JINGYU_LOCAL_TOKEN?: string;
    JINGYU_LOCAL_TRIAL?: string;
    JINGYU_LOCAL_CONTINUOUS?: string;
    JINGYU_LOCAL_CREW?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
