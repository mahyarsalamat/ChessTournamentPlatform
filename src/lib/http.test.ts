import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { rejectCrossOrigin } from "./http";

function makeRequest(url: string, headers: Record<string, string>): NextRequest {
  return new NextRequest(url, { method: "POST", headers });
}

describe("rejectCrossOrigin", () => {
  it("allows requests without an Origin header", () => {
    expect(rejectCrossOrigin(makeRequest("http://localhost:3311/api/auth/logout", {}))).toBeNull();
  });

  it("allows same-origin requests even when Next's internal URL uses localhost", () => {
    const req = makeRequest("http://localhost:3311/api/auth/logout", {
      host: "127.0.0.1:3311",
      origin: "http://127.0.0.1:3311",
    });
    expect(rejectCrossOrigin(req)).toBeNull();
  });

  it("honours forwarded host and proto headers from a reverse proxy", () => {
    const req = makeRequest("http://localhost:3000/api/profile", {
      host: "internal:3000",
      "x-forwarded-host": "chess.example.ir",
      "x-forwarded-proto": "https",
      origin: "https://chess.example.ir",
    });
    expect(rejectCrossOrigin(req)).toBeNull();

    const downgraded = makeRequest("http://localhost:3000/api/profile", {
      host: "internal:3000",
      "x-forwarded-host": "chess.example.ir",
      "x-forwarded-proto": "https",
      origin: "http://chess.example.ir",
    });
    expect(rejectCrossOrigin(downgraded)?.status).toBe(403);
  });

  it("rejects foreign, opaque and malformed origins", () => {
    for (const origin of ["https://evil.example", "http://127.0.0.1:3312", "null", "not a url", "http://localhost:3000.evil.example"]) {
      const req = makeRequest("http://localhost:3000/api/profile", {
        host: "localhost:3000",
        origin,
      });
      expect(rejectCrossOrigin(req)?.status).toBe(403);
    }
  });
});
