import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/server/auth";

const handler = toNextJsHandler(auth);

export const { GET } = handler;
export const { POST } = handler;
