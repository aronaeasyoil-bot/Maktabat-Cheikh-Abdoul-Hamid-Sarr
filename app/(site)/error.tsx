"use client";
import { useApp } from "@/components/app.tsx";
export default function Err({ reset }: { reset: () => void }) {
  const { t } = useApp();
  return <div className="page"><h1>{t.e_default}</h1><button className="btn" onClick={reset}>{t.retry}</button></div>;
}
