import { describe, expect, it } from "vitest";
import { extractRequests, shellWords } from "../src/parse-request";

describe("extractRequests", () => {
  it("parses a raw HTTP request with headers and body", () => {
    const text = "Steps:\n```\nPOST /api/x?y=1 HTTP/1.1\nHost: App.Example.com\nAuthorization: Bearer abc\nContent-Type: application/json\n\n{\"a\":1}\n```";
    const [r] = extractRequests(text);
    expect(r).toMatchObject({ method: "POST", host: "app.example.com", path: "/api/x?y=1", body: '{"a":1}', source: "raw-http" });
    expect(r!.headers).toEqual({ authorization: "Bearer abc", "content-type": "application/json" });
  });

  it("accepts HTTP/2 request lines and CRLF line endings", () => {
    const [r] = extractRequests("GET /a HTTP/2\r\nHost: h.test\r\n\r\n");
    expect(r).toMatchObject({ method: "GET", host: "h.test", path: "/a", body: null });
  });

  it("parses multi-line curl with quotes, headers, data and cookies", () => {
    const text = `$ curl -X PUT 'https://h.test/api/u/7?z=1' \\\n  -H "Authorization: Bearer t" \\\n  -b 'sid=1' \\\n  --data-raw '{"name":"x y"}' -k`;
    const [r] = extractRequests(text);
    expect(r).toMatchObject({ method: "PUT", host: "h.test", path: "/api/u/7?z=1", body: '{"name":"x y"}', source: "curl" });
    expect(r!.headers).toEqual({ authorization: "Bearer t", cookie: "sid=1" });
  });

  it("defaults curl to POST when data is present and GET otherwise", () => {
    expect(extractRequests("curl https://h.test/a -d x=1")[0]!.method).toBe("POST");
    expect(extractRequests("curl -s https://h.test/a")[0]!.method).toBe("GET");
  });

  it("ignores prose and broken URLs", () => {
    expect(extractRequests("I used GET requests and curl. It broke.")).toEqual([]);
    expect(extractRequests("curl http://[bad")).toEqual([]);
  });
});

describe("shellWords", () => {
  it("handles escapes inside double quotes and adjacent quoting", () => {
    expect(shellWords(`a "b \\"c\\"" 'd e'f`)).toEqual(["a", 'b "c"', "d ef"]);
  });
});
