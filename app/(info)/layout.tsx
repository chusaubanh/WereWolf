import type { ReactNode } from "react";
import "../home.css";
import "./info.css";
import "./card-inspect.css";
import { InspectionProvider, ModalSlot } from "@/components/Inspection";
import { SiteFooter, SiteNav } from "@/components/SiteNav";

export default function InfoLayout({ children, modal }: { children: ReactNode; modal: ReactNode }) {
  return <InspectionProvider><div className="site-home"><SiteNav />{children}<SiteFooter /><ModalSlot>{modal}</ModalSlot></div></InspectionProvider>;
}
