import { AppShell } from "@/components/app/AppShell";
import { FundingProvider } from "@/components/app/FundingProvider";
import { PrivyAuth } from "@/components/app/PrivyAuth";
import { SessionProvider } from "@/components/app/session";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <PrivyAuth>
      <SessionProvider>
        <FundingProvider>
          <AppShell>{children}</AppShell>
        </FundingProvider>
      </SessionProvider>
    </PrivyAuth>
  );
}
