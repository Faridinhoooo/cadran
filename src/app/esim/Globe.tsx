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
        ctx.fillStyle=glow?"#fff":"#f5f5f7";
        if(glow){ctx.shadowColor="#2997ff";ctx.shadowBlur=14}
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
          <stop stopColor="#4a4a50"/><stop offset=".45" stopColor="#232326"/><stop offset="1" stopColor="#0b0b0d"/>
        </radialGradient></defs>
        <circle cx="203" cy="142" r="111" fill="url(#ocean)" stroke="#ffffff" strokeOpacity=".22"/>
      </svg>
      <canvas ref={canvas} width="800" height="540"/>
      <svg viewBox="0 0 400 270" fill="none">
        <ellipse cx="203" cy="142" rx="172" ry="43" stroke="currentColor" opacity=".25" transform="rotate(-23 203 142)"/>
        {code&&<g key={code} className={s.route}>
          <path d="M66 190 Q98 53 203 142" stroke="#2997ff" strokeWidth="2" strokeDasharray="4 5"/>
          <circle cx="203" cy="142" r="12" stroke="#2997ff" strokeWidth="2"/>
          <circle cx="203" cy="142" r="5" fill="#fff"/>
        </g>}
        {/* Avion de ligne vu de dessus (nez vers la droite, sens de la trajectoire) : argenté, aileron bleu PickJust. */}
        <defs>
          <linearGradient id="pj-body" x1="0" y1="-5" x2="0" y2="5" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ffffff"/><stop offset=".55" stopColor="#e9ebef"/><stop offset="1" stopColor="#b9bec8"/>
          </linearGradient>
          <linearGradient id="pj-wing" x1="0" y1="-40" x2="0" y2="40" gradientUnits="userSpaceOnUse">
            <stop stopColor="#d7dbe2"/><stop offset=".5" stopColor="#f4f5f7"/><stop offset="1" stopColor="#c3c8d1"/>
          </linearGradient>
        </defs>
        <g className={s.plane}><g className={s.depth}><g transform="scale(.55)" stroke="#1d1d1f" strokeOpacity=".25" strokeWidth=".8" strokeLinejoin="round">
          <rect x="-1" y="-17.5" width="12" height="5" rx="2.5" fill="#8d95a3"/>
          <rect x="-1" y="12.5" width="12" height="5" rx="2.5" fill="#8d95a3"/>
          <path fill="url(#pj-wing)" d="M12 -4.5L-14 -37Q-16 -39.5 -19 -39.5H-21L-12 -4.5Z"/>
          <path fill="url(#pj-wing)" d="M12 4.5L-14 37Q-16 39.5 -19 39.5H-21L-12 4.5Z"/>
          <path fill="url(#pj-wing)" d="M-32 -4L-42 -16Q-43 -17.5 -45 -17.5H-47L-42 -4Z"/>
          <path fill="url(#pj-wing)" d="M-32 4L-42 16Q-43 17.5 -45 17.5H-47L-42 4Z"/>
          <path fill="url(#pj-body)" d="M-46 0C-46 -2.8 -43 -4.5 -37 -4.5H30C40 -4.5 47 -2.6 50 0C47 2.6 40 4.5 30 4.5H-37C-43 4.5 -46 2.8 -46 0Z"/>
          <path fill="#2997ff" stroke="none" d="M-45 -1H-31Q-29.8 0 -31 1H-45Z"/>
          <path fill="#1d1d1f" fillOpacity=".6" stroke="none" d="M41.5 -2.7Q45.5 -1.5 46.6 0Q45.5 1.5 41.5 2.7Q42.6 0 41.5 -2.7Z"/>
        </g></g></g>
      </svg>
    </div>
    <button className={s.pause} onClick={()=>setPaused(!paused)} aria-label={paused?"Relancer l’animation":"Suspendre l’animation"}>{paused?"▶":"Ⅱ"}</button>
  </>;
}
