import Downloader from "@/components/Downloader";
import LoginForm from "@/components/LoginForm";
import { isAuthenticated } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const authed = await isAuthenticated();
  return (
    <main>
      <h1>CPark Downloader</h1>
      {authed ? <Downloader /> : <LoginForm />}
    </main>
  );
}
