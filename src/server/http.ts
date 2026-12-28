import "server-only";
import type { z } from "zod";

/** Throw this anywhere in a route to answer with a clear message for the person using the app. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const closedError = () => new HttpError(410, "This sharing point has closed.");

type Handler<C> = (request: Request, context: C) => Promise<Response>;

export function route<C>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof HttpError) {
        return Response.json({ error: error.message }, { status: error.status });
      }
      // The browser hung up (a cancelled upload, a closed tab). Nobody is left to answer.
      if (request.signal.aborted) return new Response(null, { status: 499 });
      console.error(`[${request.method} ${new URL(request.url).pathname}]`, error);
      return Response.json({ error: "Something went wrong on the server. Try again." }, { status: 500 });
    }
  };
}

export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  // Requiring JSON means another site can't post here with a plain HTML form.
  if (!request.headers.get("content-type")?.includes("application/json")) {
    throw new HttpError(415, "Expected JSON.");
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request.");
  return parsed.data;
}
