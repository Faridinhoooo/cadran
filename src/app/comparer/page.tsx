import type { Metadata } from "next";
import { CompareView } from "@/components/CompareView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Comparer des smartphones", description: "Compare jusqu'à quatre smartphones côte à côte : prix relevés, écran, puce, photo, autonomie et durée des mises à jour, avec la source de chaque valeur.", alternates: { canonical: "/comparer" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CompareView sp={await searchParams} />;
}
