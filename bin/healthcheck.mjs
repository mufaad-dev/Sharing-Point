// Used by Docker. Asks the running app whether it is well, on whichever port it uses now.
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

try {
  const port = readFileSync(join(tmpdir(), "sharing-point.port"), "utf8");
  const response = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(4_000) });
  process.exit(response.ok ? 0 : 1);
} catch {
  process.exit(1);
}
