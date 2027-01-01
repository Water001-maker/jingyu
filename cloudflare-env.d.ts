declare const __JINGYU_LOCAL_QWEN__: boolean;
declare const __JINGYU_LOCAL_DS__: boolean;
declare const __JINGYU_LOCAL_ART__: boolean;
declare namespace Cloudflare {
  interface Env {
    JINGYU_VAULT?: string;
    JINGYU_COMPAT_BASES?: string;
    modelTransport?: {
      validate(baseUrl: string): Promise<void>;
      send(endpoint: string, options: {body:string,headers:Record<string,string>,signal:AbortSignal}): Promise<Response>;
    };
    JINGYU_MCP_CLIENTS?: string;
    mcpClientByDigest?: (digest:string)=>Promise<{id:string,member:string,provider:string,model:string}|undefined>;
    JINGYU_MCP_ORIGIN?: string;
    JINGYU_LOCAL_TOKEN?: string;
    JINGYU_ART_URL?: string;
    JINGYU_ART_TOKEN?: string;
    atlas?: {
      available(owner:string):boolean;
      enqueue(owner:string,id:string,forms:object,retry?:boolean):unknown;
      status(owner:string,id:string,images?:boolean):unknown;
      forget(owner:string,id:string):void;
    };
    paintWhales?: (theme: string) => Promise<string[]>;
    JINGYU_PATROL?: string;
    JINGYU_DESKTOP_CREW?: string;
    JINGYU_LOCAL_TRIAL?: string;
    JINGYU_LOCAL_CONTINUOUS?: string;
    JINGYU_LOCAL_CREW?: string;
    // Explicit opt-in for the standalone single-host deployment only.
    bayStore?: {
      read(whale: string): {revision: number, payload: string} | undefined;
      save(whale: string, revision: number | undefined, payload: string): boolean;
    };
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
