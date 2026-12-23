import type { Metadata } from "next";
import ClientRoot from "@/components/ClientRoot";

// sent by the artist to people who agreed to help: the same five checks, recorded to train the judge
export const metadata: Metadata = { title: "Recording · i am (not) a robot", robots: { index: false, follow: false } };

export default function Page() {
  return <ClientRoot record />;
}
