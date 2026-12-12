import type { Metadata } from "next";
import { CompareView } from "@/components/CompareView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Comparer des smartphones", description: "Compare jusqu’à trois smartphones côte à côte selon le prix, l’écran, la puce, la photo, l’autonomie et la durée des mises à jour.", alternates: { canonical: "/comparer" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CompareView sp={await searchParams} />;
}
