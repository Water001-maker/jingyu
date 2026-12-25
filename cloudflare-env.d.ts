declare namespace Cloudflare {
  interface Env {
    JINGYU_VAULT?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
