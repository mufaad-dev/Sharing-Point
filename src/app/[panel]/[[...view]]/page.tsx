import { notFound, redirect } from "next/navigation";
import { Account } from "@/components/admin/account";
import { Appearance } from "@/components/admin/appearance";
import { Domain } from "@/components/admin/domain";
import { RoomDetail } from "@/components/admin/room-detail";
import { Rooms } from "@/components/admin/rooms";
import { Sharing } from "@/components/admin/sharing";
import { SignedOut } from "@/components/admin/signed-out";
import { currentSession } from "@/server/admin-auth";
import { settings } from "@/server/settings";

export default async function PanelPage({ params }: { params: Promise<{ panel: string; view?: string[] }> }) {
  const { panel, view = [] } = await params;
  if (panel !== settings().adminPath) notFound();
  // Moving between pages doesn't run the layout again, so this checks for itself.
  if (!(await currentSession())) return <SignedOut />;

  const [name, id, ...rest] = view;
  if (rest.length === 0) {
    if (name === "rooms" && id) return <RoomDetail key={id} roomId={id} />;
    if (!id) {
      if (name === "rooms") return <Rooms />;
      if (name === "appearance") return <Appearance />;
      if (name === "domain") return <Domain />;
      if (name === "sharing") return <Sharing />;
      if (name === "account") return <Account />;
    }
  }
  redirect(`/${panel}/rooms`);
}
