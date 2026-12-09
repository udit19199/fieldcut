import { wellKnown } from "@/lib/server/well-known";

export const GET = wellKnown("/api/auth/.well-known/openid-configuration");
