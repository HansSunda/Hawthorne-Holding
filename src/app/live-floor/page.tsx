import { getCurrentUser } from "@/lib/auth";
import { loadAllSubsidiariesLiveFloor } from "@/lib/liveFloorQueries";
import { AppShell } from "@/components/AppShell";
import { LiveFloorClient } from "@/components/LiveFloorClient";

export const dynamic = "force-dynamic";

export default async function LiveFloorPage() {
  const [user, data] = await Promise.all([
    getCurrentUser(),
    loadAllSubsidiariesLiveFloor(),
  ]);

  return (
    <AppShell
      user={user}
      clock={data.clock}
      consolidatedCash={data.consolidatedCash}
    >
      <LiveFloorClient clock={data.clock} entities={data.entities} />
    </AppShell>
  );
}
