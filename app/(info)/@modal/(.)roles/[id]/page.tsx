import { notFound } from "next/navigation";
import { RoleInspectionDialog } from "@/components/RoleInspectionDialog";
import { ROLE_ORDER, ROLES, type RoleId } from "@/lib/roles";

const isRole = (id: string): id is RoleId => Object.hasOwn(ROLES, id);

export const generateStaticParams = () => ROLE_ORDER.map((id) => ({ id }));

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isRole(id)) notFound();
  return <RoleInspectionDialog id={id} />;
}
