import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoleDetail } from "@/components/RoleDetail";
import { ROLE_ORDER, ROLES, type RoleId } from "@/lib/roles";

type Props = { params: Promise<{ id: string }> };
const isRole = (id: string): id is RoleId => Object.hasOwn(ROLES, id);

export const generateStaticParams = () => ROLE_ORDER.map((id) => ({ id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!isRole(id)) return { title: "Không tìm thấy nhân vật | WereWolf" };
  return { title: `${ROLES[id].name} | Nhân vật | WereWolf`, description: ROLES[id].short };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!isRole(id)) notFound();
  return <RoleDetail id={id} />;
}
