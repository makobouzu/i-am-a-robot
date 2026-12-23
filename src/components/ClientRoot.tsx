"use client";

import dynamic from "next/dynamic";

// pointer / audio / canvas measurements are browser-only
const App = dynamic(() => import("./App"), {
  ssr: false,
  loading: () => <div className="boot">LOADING…</div>,
});

export default function ClientRoot({ record = false }: { record?: boolean }) {
  return <App record={record} />;
}
