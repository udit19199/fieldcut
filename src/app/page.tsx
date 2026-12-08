import { Landing } from "@/components/landing/landing";
import { getPageSession } from "@/lib/server/page-auth";

export default async function HomePage() {
  const session = await getPageSession();
  return <Landing signedIn={session !== null} />;
}
