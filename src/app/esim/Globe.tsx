import { useEffect, useRef, useState } from "react";
import centres from "../../../public/esim/centres.json";
import land from "./land.json";
import s from "./travel.module.css";

const rad=Math.PI/180;
function vector([lat,lon]:number[]){
  const r=Math.cos(lat*rad);
  return [r*Math.cos(lon*rad),r*Math.sin(lon*rad),Math.sin(lat*rad)];
}
const dots=land.map(vector);
const lights=["JP","US","MA","TR","TH","BR","ZA","AU","IN","FR"].map(code=>vector(centres[code as keyof typeof centres]));

export default function Globe({code}:{code?:string}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const position=useRef([22,12]);
  const [paused,setPaused]=useState(false);
  useEffect(()=>{
    const el=canvas.current;
    const ctx=el?.getContext("2d");
    if(!ctx||!el)return;
    const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
    const target=code?centres[code as keyof typeof centres]:undefined;
    const marker=target&&vector(target);
    let frame=0,last=0,visible=true;
    function draw(t:number){
      if(!ctx||!visible||document.hidden)return;
      if(t-last<32&&last){frame=requestAnimationFrame(draw);return}
      const dt=Math.min(64,t-last);last=t;
      const still=paused||motion.matches;
      let [lat,lon]=position.current;
      const k=still?1:1-Math.exp(-dt/310);
      const turn=((target?.[1]??lon)-lon+540)%360-180;
      lat+=((target?.[0]??22)-lat)*k;
      lon=target?lon+turn*k:lon+(still?0:dt*.003);
      position.current=[lat,((lon+540)%360)-180];
      const a=Math.sin(lon*rad),b=Math.cos(lon*rad),c=Math.sin(lat*rad),d=Math.cos(lat*rad);
      ctx.setTransform(2,0,0,2,0,0);
      ctx.clearRect(0,0,400,270);
      function point([x,y,z]:number[],size:number,glow=false){
        if(!ctx)return;
        const u=x*b+y*a,depth=u*d+z*c;
        if(depth<0.015)return;
        ctx.globalAlpha=glow?1:.32+.52*depth;
        ctx.fillStyle=glow?"#fff":"#c7eeff";
        if(glow){ctx.shadowColor="#9bffff";ctx.shadowBlur=14}
        ctx.beginPath();ctx.arc(203+110*(y*b-x*a),142-110*(z*d-u*c),size,0,Math.PI*2);ctx.fill();
        if(glow)ctx.shadowBlur=0;
      }
      dots.forEach(v=>point(v,1.22));
      lights.forEach(v=>point(v,2.1,true));
      if(marker){point(marker,5,true)}
      if(!still&&(!target||Math.abs(turn)>.02||Math.abs(target[0]-lat)>.02))frame=requestAnimationFrame(draw);
    }
    const start=()=>{cancelAnimationFrame(frame);last=0;frame=requestAnimationFrame(draw)};
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;start()});
    observer.observe(el);
    motion.addEventListener("change",start);
    document.addEventListener("visibilitychange",start);
    start();
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);motion.removeEventListener("change",start);document.removeEventListener("visibilitychange",start)};
  },[code,paused]);
  return <>
    <div className={s.globe} aria-hidden="true" data-paused={paused}>
      <svg viewBox="0 0 400 270" fill="none">
        <defs><radialGradient id="ocean" cx=".28" cy=".2" r=".83">
          <stop stopColor="#92e5ff"/><stop offset=".35" stopColor="#517ff0"/>
          <stop offset=".78" stopColor="#343bad"/><stop offset="1" stopColor="#191c59"/>
        </radialGradient></defs>
        <circle cx="203" cy="142" r="111" fill="url(#ocean)" stroke="#bceaff"/>
      </svg>
      <canvas ref={canvas} width="800" height="540"/>
      <svg viewBox="0 0 400 270" fill="none">
        <ellipse cx="203" cy="142" rx="172" ry="43" stroke="#b9daff" opacity=".55" transform="rotate(-23 203 142)"/>
        {code&&<g key={code} className={s.route}>
          <path d="M66 190 Q98 53 203 142" stroke="white" strokeWidth="2" strokeDasharray="4 5"/>
          <circle cx="203" cy="142" r="12" stroke="white" strokeWidth="2"/>
          <circle cx="203" cy="142" r="5" fill="#fff"/>
        </g>}
        <g className={s.plane}><path transform="scale(.67)" fill="white" d="M-31 -5L-40 -17H-46L-43 0L-46 17H-40L-31 5H-11L-24 36H-15L7 5H25Q43 0 25 -5H7L-15 -36H-24L-11 -5Z"/></g>
      </svg>
    </div>
    <button className={s.pause} onClick={()=>setPaused(!paused)} aria-label={paused?"Relancer l’animation":"Suspendre l’animation"}>{paused?"▶":"Ⅱ"}</button>
  </>;
}
