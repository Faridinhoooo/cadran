import { notFound } from "next/navigation";
import { travelGuides } from "@/lib/travel-guides";
import EsimPage from "../page";
type Props = {params:Promise<{pays:string}>};
async function guide({params}:Props){
  const {pays}=await params;
  return travelGuides.find(g=>g.slug===pays)??notFound();
}
export async function generateMetadata(props:Props){
  const g=await guide(props);
  return {title:"eSIM "+g.name+" · "+g.title,description:g.tip,alternates:{canonical:"/esim/"+g.slug}};
}
export default async function Page(props:Props){
  const g=await guide(props);
  return <EsimPage searchParams={Promise.resolve({pays:g.slug})}/>;
}
