import type { Metadata } from "next";
import ArchiveLibrary from "@/components/chronicle/archive/ArchiveLibrary";

export const metadata: Metadata = {
  title: "WereWolf Chronicles — The Forgotten Tales",
  robots: { index: false, follow: false },
};

export default function ArchivePage() {
  return <ArchiveLibrary />;
}
