import type { IncomingMessage, ServerResponse } from "http";
import app from "../server.js";

// Export Express request handler for Vercel Serverless Functions while preserving /api/... subpaths
export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.url) {
    try {
      const parsed = new URL(req.url, "http://localhost");
      const originalPath = parsed.searchParams.get("__vercel_path");
      if (originalPath) {
        parsed.searchParams.delete("__vercel_path");
        const qs = parsed.searchParams.toString();
        req.url = qs ? `${originalPath}?${qs}` : originalPath;
      }
    } catch {
      // Keep original req.url if parsing fails
    }
  }
  return app(req as any, res as any);
}
