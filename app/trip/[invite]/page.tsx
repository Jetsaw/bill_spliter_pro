import { TripWorkspace } from "@/components/TripWorkspace";

export default async function TripPage({ params }: { params: Promise<{ invite: string }> }) {
  const { invite } = await params;
  return <TripWorkspace invite={invite} />;
}
