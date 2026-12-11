import type { ReactNode } from "react";
import "../home.css";
import "./info.css";
import "./card-inspect.css";
import { InspectionProvider, ModalSlot } from "@/components/Inspection";
import { InspectionHost } from "@/components/RoleInspectionDialog";
import { SiteFooter, SiteNav } from "@/components/SiteNav";

export default function InfoLayout({ children, modal }: { children: ReactNode; modal: ReactNode }) {
  return <InspectionProvider><div className="site-home"><SiteNav />{children}<SiteFooter /><InspectionHost /><ModalSlot>{modal}</ModalSlot></div></InspectionProvider>;
}
