import { auth } from "./auth";

export const wellKnown = (path: string) => async (req: Request) =>
  await auth.handler(new Request(new URL(path, req.url), { headers: req.headers }));
