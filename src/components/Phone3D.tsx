"use client";

import { wallpaperIndex } from "@/lib/visual";
import { useEffect, useRef, useState } from "react";
import type { Swatch } from "@/lib/colors";
import type { phoneShape } from "@/lib/phone-shape";
import type * as T from "three";
import { elide } from "@/lib/elide";

export interface Phone3DProps {
  shape: ReturnType<typeof phoneShape>;
  name: string;
  heightMm: number;
  widthMm: number;
  thicknessMm: number;
  approximate?: boolean;
  form: string | null;
  lenses: number;
  swatches: Swatch[];
  officialColors: boolean;
  layout: Phone3DProps["shape"]["camera"];
}

type Viewer = Phone3DProps & {
  varyWallpaper?: boolean;
  photoView?: string | null;
  onSnap?: (view: "face" | "dos") => void;
  children: React.ReactNode;
  active: boolean;
  onActive: (active: boolean) => void;
  onFail: () => void;
};

export function Phone3D(p: Viewer) {
  const angle = useRef(p.photoView === undefined ? Math.PI - .34 : 0);
  const draw = useRef(() => {});
  const [closed, setClosed] = useState(false);
  const foldTo = useRef<(close: boolean) => void>(() => {});
  const book = p.form === "pliable", flip = p.form === "clapet";
  const hinged = book || flip;
  const gesture = useRef<{ id: number; x: number; y: number; start: number } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const setColor = useRef<(hex: string) => void>(() => {});
  const [color, setColorState] = useState(0);
  const [state, setState] = useState<"chargement" | "pret" | "erreur">("chargement");

  useEffect(() => {
    if (!p.active) return;
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      try {
        const THREE = await import("three");
        const { RoundedBoxGeometry } = await import("three/examples/jsm/geometries/RoundedBoxGeometry.js");
        const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
        if (disposed || !host.current) return;
        const el = host.current;
        const W = () => el.clientWidth;
        const H = () => el.clientHeight;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(W(), H());
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        el.appendChild(renderer.domElement);
        renderer.domElement.setAttribute("aria-hidden", "true");

        const scene = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(renderer);
        const room = new RoomEnvironment();
        const lighting = pmrem.fromScene(room, 0.04);
        scene.environment = lighting.texture;
        room.dispose();
        pmrem.dispose();

        // 1 unité = 10 mm.
        const w = p.widthMm / (book ? 20 : 10), h = p.heightMm / (flip ? 20 : 10), t = p.thicknessMm / 10;
        const { id, apple, pro, pixel, ultra, diagonal, notch, se } = p.shape;
        const rugged = p.form === "durci", sony = id.startsWith("sony-");
        const radius = w * (hinged ? .055 : rugged || sony ? .065 : ultra && /S2[234]/.test(p.name) ? 0.038 : apple || pixel ? 0.148 : 0.105);
        const phone = new THREE.Group();
        const assembly = new THREE.Group(), pivot = new THREE.Group();
        assembly.add(phone, pivot);
        // Une extrusion sépare le rayon des coins de l'épaisseur des tranches.
        function outline(width: number, height: number, r: number) {
          const s = new THREE.Shape();
          const x = width / 2, y = height / 2;
          r = Math.min(x, y, r);
          s.absarc(x-r, -y+r, r, -Math.PI/2, 0, false);
          s.absarc(x-r, y-r, r, 0, Math.PI/2, false);
          s.absarc(-x+r, y-r, r, Math.PI/2, Math.PI, false);
          s.absarc(-x+r, -y+r, r, Math.PI, 1.5*Math.PI, false);
          s.closePath();
          return s;
        }
        function slab(width: number, height: number, depth: number, r: number) {
          const b = Math.min(0.045, depth / 4);
          const geo = new THREE.ExtrudeGeometry(outline(width-2*b, height-2*b, r-b), {
            depth: depth-2*b, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 10,
          });
          return geo.translate(0,0,b-depth/2);
        }
        const hex = p.swatches[color]?.hex ?? "#34383f";
        const bodyMat = new THREE.MeshStandardMaterial({ color: hex, metalness: 0.78, roughness: pro ? 0.21 : 0.33 });
        const backMat = new THREE.MeshPhysicalMaterial({color: hex, roughness: 0.56, metalness: 0.13, clearcoat: 0.06, envMapIntensity: .64});
        const dark = new THREE.MeshBasicMaterial({color: "#06070b"});
        phone.add(new THREE.Mesh(slab(w,h,t,radius), bodyMat));
        const panel = (width: number, height: number, r: number, z: number, material: T.Material, x=0, y=0) => {
          const mesh = new THREE.Mesh(new THREE.ShapeGeometry(outline(width,height,r)), material);
          mesh.position.set(x,y,z);
          if (z < 0) mesh.rotation.y = Math.PI;
          phone.add(mesh);
          return mesh;
        };
        panel(w-.1,h-.1,radius-.05,-t/2-.003,backMat);
        panel(w-.08,h-.08,radius-.04,t/2+.002,dark);
        const bezel = se ? .36 : rugged ? .34 : apple && notch ? .28 : .18;
        const sw = w-2*bezel, sh = se ? h-3.1 : sony ? h-1.36 : h-2*bezel;
        const shape = outline(sw,sh,se ? .02 : radius-bezel);
        const canvas = document.createElement("canvas");
        canvas.width = 512; canvas.height = 1024;
        const g = canvas.getContext("2d")!;
        const hues = apple ? ["#091029","#5a70f7","#c7dcff","#38206f"] :
          pixel ? ["#072f3d","#217893","#aafde4","#176058"] :
          id.startsWith("nothing-") ? ["#060608","#85868d","#fff","#2c2d34"] :
          /^(xiaomi|redmi|poco)-/.test(id) ? ["#08172a","#2576cc","#e3fbff","#193c65"] :
          /^(oneplus|realme|oppo)-/.test(id) ? ["#2f1029","#dd683c","#ffe2a1","#63344f"] :
          ["#160f35","#9762dc","#ffd0c7","#3c2b85"];
        if (p.varyWallpaper) {
          const variant = wallpaperIndex(id);
          const backdrop = g.createLinearGradient(0, 0, 512, 1024);
          backdrop.addColorStop(0, hues[0]);
          backdrop.addColorStop(1, hues[3]);
          g.fillStyle = backdrop;
          g.fillRect(0, 0, 512, 1024);
          for (let layer = 0; layer < 4; layer++) {
            const y = 310 + layer * 180 + (variant % 4) * 24;
            const tilt = variant % 2 === 0 ? 1 : -1;
            const light = g.createLinearGradient(0, y - 100, 512, y + 100);
            light.addColorStop(0, hues[3]);
            light.addColorStop(.58, hues[1]);
            light.addColorStop(.82, hues[2]);
            light.addColorStop(1, hues[1]);
            g.fillStyle = light;
            g.globalAlpha = .52 + layer * .08;
            g.beginPath();
            if (variant < 4) {
              g.ellipse(256 + tilt * (170 - layer * 80), y, 350, 118, tilt * .55, 0, Math.PI * 2);
            } else if (variant < 8) {
              g.moveTo(-20, y);
              g.bezierCurveTo(100, y - tilt * 250, 300, y + tilt * 220, 540, y - 95);
              g.lineTo(540, y);
              g.bezierCurveTo(300, y + tilt * 240, 100, y - tilt * 145, -20, y + 95);
              g.closePath();
            } else {
              g.moveTo(-30, y + 120);
              g.lineTo(140 + 38 * (variant % 4), y - 134);
              g.lineTo(540, y + tilt * 35);
              g.lineTo(540, y + 180);
              g.closePath();
            }
            g.fill();
          }
          g.globalAlpha = 1;
        } else {
          g.fillStyle = hues[0]; g.fillRect(0,0,512,1024);
          for (let i=0;i<4;i++) {
            const x = i%2 ? 520 : -30, y = 110 + i*265;
            const grad = g.createRadialGradient(x,y,0,x,y,460);
            grad.addColorStop(0,hues[0]); grad.addColorStop(.65,hues[3]);
            grad.addColorStop(.92,hues[1]); grad.addColorStop(1,hues[2]);
            g.fillStyle=grad; g.beginPath(); g.arc(x,y,460,0,Math.PI*2); g.fill();
          }
        }
        const cover = hinged ? document.createElement("canvas") : null;
        if (cover) {
          cover.width=512;
          cover.height=Math.round(512*sh/sw);
          const c = cover.getContext("2d")!;
          c.drawImage(canvas,0,0,512,cover.height);
          c.fillStyle="#fff";
          c.textAlign="center";
          c.font="600 96px system-ui";
          c.fillText("12:30",256,flip ? cover.height*.65 : 218);
        }
        g.fillStyle="#fff"; g.textAlign="center"; g.font="600 108px system-ui";
        g.save();
        if (book) g.scale(.5,1);
        g.fillText("12:30",256,232);
        g.restore();
        if (!se) g.fillRect(180,996,152,6);
        const screenTex = new THREE.CanvasTexture(canvas);
        const coverTex = cover && new THREE.CanvasTexture(cover);
        if (coverTex) coverTex.colorSpace = THREE.SRGBColorSpace;
        screenTex.colorSpace = THREE.SRGBColorSpace;
        const screenGeo = new THREE.ShapeGeometry(shape, 12);
        // UV de la forme : ramenées sur [0,1].
        const uv = screenGeo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + sw / 2) / sw, (uv.getY(i) + sh / 2) / sh);
        const screen = new THREE.Mesh(screenGeo, new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
        screen.position.z = t / 2 + 0.004;
        phone.add(screen);
        // Le volet mobile pivote sur le bord intérieur du verre. Le dos photo reste fixe.
        if (hinged) {
          const second = phone.clone();
          pivot.add(second);
          const dx = book ? w/2 : 0, dy = flip ? h/2 : 0;
          phone.position.set(dx,dy,0);
          pivot.position.z = t/2+.02;
          second.position.set(-dx,-dy,-pivot.position.z);
          const hinge = new THREE.Mesh(new THREE.CylinderGeometry(t*.51,t*.51,(flip?w:h)-.46,32),bodyMat);
          if (flip) hinge.rotation.z = Math.PI/2;
          assembly.add(hinge);
          // Une seule image continue sur l'écran intérieur, un autre cadrage sur le capot.
          const outer = screen.clone();
          outer.material = new THREE.MeshBasicMaterial({map:coverTex,toneMapped:false});
          outer.geometry = screenGeo.clone();
          outer.rotation.y = Math.PI;
          outer.position.z = -t/2-.012;
          if (book) {
            second.add(outer);
            const dot = new THREE.Mesh(new THREE.CircleGeometry(.15,24),dark);
            dot.rotation.y = Math.PI;
            dot.position.set(0,h/2-.55,-t/2-.018);
            second.add(dot);
          } else {
            const small = id.endsWith("flip4");
            outer.scale.set(small ? .46 : .97,small ? .31 : .95,1);
            if (small) outer.position.set(-w*.19,h*.25,-t/2-.012);
            phone.add(outer);
          }
          const otherScreen = second.children[phone.children.indexOf(screen)] as T.Mesh<T.ShapeGeometry>;
          otherScreen.geometry = screenGeo.clone();
          const otherUV = otherScreen.geometry.attributes.uv;
          for (let i=0;i<uv.count;i++) {
            const u=uv.getX(i), v=uv.getY(i);
            uv.setXY(i,book ? (1+u)/2 : u,flip ? (1+v)/2 : v);
            otherUV.setXY(i,book ? u/2 : u,flip ? v/2 : v);
          }
        }
        // Caméra avant : poinçon, îlot dynamique ou encoche en goutte.
        const frontMat = new THREE.MeshBasicMaterial({ color: "#000" });
        if (sony) {
          panel(.24,.24,.12,t/2+.01,new THREE.MeshBasicMaterial({color:"#22273a"}),-w*.24,h/2-.34);
          panel(1.7,.06,.03,t/2+.01,bodyMat,0,h/2-.17);
        } else if (se) {
          panel(.98,.98,.49,t/2+.01,bodyMat,0,-h/2+.79);
          panel(.87,.87,.435,t/2+.02,dark,0,-h/2+.79);
          panel(1.3,.09,.045,t/2+.01,bodyMat,0,h/2-.83);
        } else if (notch) {
          panel(w * (/12/.test(p.name) ? .48 : .36), .76, .23, t/2+.012,dark,0,sh/2-.18);
        } else if (p.layout.front === "pill") {
          panel(2.06,.57,.285,t/2+.012,dark,0,sh/2-.48);
        } else if (p.layout.front === "drop") {
          const drop = new THREE.Mesh(new THREE.CircleGeometry(w * 0.045, 32, Math.PI, Math.PI), frontMat);
          drop.position.set(0, sh / 2, t / 2 + 0.008);
          phone.add(drop);
        } else {
          const punch = new THREE.Mesh(new THREE.CircleGeometry(Math.min(w, h) * 0.022, 24), frontMat);
          punch.position.set(book ? sw*.37 : 0, sh / 2 - .38, t / 2 + 0.006);
          phone.add(punch);
        }

        // Bloc photo au dos, selon la disposition de la gamme. Repère « vu de dos » (bx vers la droite vu de dos),
        // converti en repère de la face avant par x = -bx.
        const L = p.layout;
        const n = Math.max(1, Math.min(L.arrange === "column-plus" ? 5 : 4, p.lenses));
        const lensR = apple ? (se ? .35 : pro ? (/12/.test(p.name) ? .62 : .73) : .59) : L.island === "circle" ? Math.min(w * 0.095, 0.58) : L.island === "none" ? Math.min(w * 0.095, 0.56) : Math.min(w * 0.105, 0.6);
        const gap = lensR * 2.35;
        let offs: [number, number][] = [];
        const arrange = L.arrange === "triangle" && n < 3 ? "column" : L.arrange;
        const xiaomi15 = id === "xiaomi-15-ultra";
        if (xiaomi15) offs = [[1.38,1.04],[-1.78,-1.04],[.18,-1.04],[1.78,-1.04]];
        else if (id === "nothing-phone-3") offs = [[0,0],[1.68,1.66],[1.68,0]];
        else if (arrange === "column-plus" && n === 3) offs = [[0,gap/2],[0,-gap/2],[gap,gap/2]];
        else if (diagonal) offs = [[-.65,.65],[.65,-.65]];
        else if (arrange === "column") offs = Array.from({ length: n }, (_, i) => [0, ((n - 1) / 2 - i) * gap] as [number, number]);
        else if (arrange === "row") offs = Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * gap, 0] as [number, number]);
        else if (arrange === "grid") {
          const rows = Math.ceil(n / 2);
          offs = n === 1 ? [[0, 0]] : Array.from({ length: n }, (_, i) => [((i % 2) - 0.5) * gap, ((rows - 1) / 2 - Math.floor(i / 2)) * gap] as [number, number]);
          // 3 objectifs en carré : haut gauche, haut droite, bas droite ; le flash occupe la case en bas à gauche.
          if (n === 3) offs = [[-0.5 * gap, 0.5 * gap], [0.5 * gap, 0.5 * gap], [0.5 * gap, -0.5 * gap]];
        } else if (arrange === "triangle") {
          offs = ([[-0.45 * gap, 0.5 * gap], [-0.45 * gap, -0.5 * gap], [0.5 * gap, 0], [0.5 * gap, gap * 0.9]] as [number, number][]).slice(0, n);
        } else if (arrange === "ring") {
          const rr = n === 1 ? 0 : gap * (n <= 3 ? 0.62 : 0.72);
          offs = Array.from({ length: n }, (_, i) => {
            const a = Math.PI / 2 + (i * 2 * Math.PI) / n;
            return [Math.cos(a) * rr, Math.sin(a) * rr] as [number, number];
          });
        } else {
          const c = Math.min(n, 3);
          offs = Array.from({ length: c }, (_, i) => [0, ((c - 1) / 2 - i) * gap] as [number, number]);
          for (let i = 3; i < n; i++) offs.push([gap * 0.95, ((c - 1) / 2 - (i - 3) - 0.5) * gap]);
        }
        const xs = offs.map((o) => o[0]), ys = offs.map((o) => o[1]);
        const ext = { x: Math.max(...xs) - Math.min(...xs), y: Math.max(...ys) - Math.min(...ys), cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 };
        offs = offs.map(([x, y]) => [x - ext.cx, y - ext.cy] as [number, number]);
        const pad = lensR * 1.35;
        let iw = ext.x + pad * 2, ih = ext.y + pad * 2;
        // Galaxy A33/A53 : îlot rectangulaire vertical (3 objectifs en colonne, un 4e et le flash à côté).
        const plusIsland = L.island === "square" && arrange === "column-plus" && offs.length === 4;
        if (L.island === "square" && arrange === "column-plus") { iw = ext.x + pad * 2.5; ih = ext.y + pad * 2.1; }
        else if (L.island === "square") iw = ih = Math.max(iw, ih);
        if (L.island === "circle") iw = ih = L.position === "tc" ? w*(xiaomi15 ? .805 : /ultra|vivo/.test(id) ? .76 : .61) : Math.max(ext.x, ext.y) + pad * 2.6;
        const margin = w * 0.06;
        // Plateau Apple : bord à bord ; bandeau Pixel (îlot sombre) : en retrait des bords et un peu plus bas.
        const barW = pixel && /Pixel [678]/.test(p.name) ? w : L.dark ? w * 0.86 : w - 0.18;
        const islandCx = L.island === "bar" || L.position === "tc" ? 0 : -w / 2 + iw / 2 + margin;
        const islandCy = L.island === "circle" ? h / 2 - ih / 2 - h * 0.05 : L.island === "bar" && L.dark ? h / 2 - ih / 2 - h * 0.07 : h / 2 - ih / 2 - margin * (L.island === "bar" ? 0.5 : 1);
        // Colonne dans un îlot carré : objectifs à gauche (vu de dos), place laissée au flash à droite.
        const groupCx = pixel && L.island==="bar" ? -.48 : L.island === "bar" && L.position === "tl" ? -barW / 2 + iw / 2 + margin * 0.6
          : L.island === "square" && arrange === "column" ? islandCx - (iw - (ext.x + pad * 2)) / 2 : islandCx;
        const islandMat = new THREE.MeshPhysicalMaterial({ color: "#2a2b30", metalness: 0.24, roughness: 0.46, clearcoat: .12, envMapIntensity: .65 });
        // Plateau « bar » : même teinte que le dos, légèrement contrastée pour rester visible (éclaircie si le dos est sombre).
        const tintBar = (hex: string) => {
          const c = new THREE.Color(hex);
          const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
          islandMat.color.copy(lum < 0.15 ? c.lerp(new THREE.Color("#ffffff"), 0.022) : c.multiplyScalar(0.88));
        };
        const tintIsland = !L.dark && L.island !== "none";
        if (tintIsland) tintBar(hex);
        if (L.dark) {
          islandMat.color.set("#0c0d12");
          islandMat.envMapIntensity = .24;
        }
        const circular = L.island === "circle";
        const plateDepth = xiaomi15 ? .42 : circular ? .24 : .14;
        const plateZ = -t/2 - plateDepth + .01;
        if (L.island !== "none") {
          const bw = L.island === "bar" ? barW : iw;
          const geo = L.island === "circle"
            ? new THREE.CylinderGeometry(iw / 2, iw / 2, plateDepth, 96)
            : slab(bw, ih, 0.14, Math.min(bw, ih) * (L.island.startsWith("pill") || (L.island === "bar" && L.dark) ? 0.49 : 0.26));
          const island = new THREE.Mesh(geo, islandMat);
          if (L.island === "circle") island.rotation.x = Math.PI / 2;
          island.position.set(-islandCx, islandCy, plateZ + plateDepth/2);
          phone.add(island);
          if (circular) {
            // Le cerclage dépasse légèrement du verre et reste visible de profil.
            const rim = new THREE.MeshStandardMaterial({color:"#b4ada1",metalness:.86,roughness:.27});
            for (const z of [plateZ, -t/2-.035]) {
              const edge = new THREE.Mesh(new THREE.TorusGeometry(iw/2-.015,.047,8,96),rim);
              edge.position.set(-islandCx,islandCy,z);
              phone.add(edge);
            }
            if (L.dark) {
              const cover = new THREE.MeshStandardMaterial({
                color:"#0c101b", roughness:.32, metalness:.45, envMap:lighting.texture, envMapIntensity:.045,
              });
              panel(iw-.12,iw-.12,iw/2,plateZ-.005,cover,-islandCx,islandCy);
              const inner = new THREE.Mesh(new THREE.RingGeometry(iw/2-.16,iw/2-.125,96),new THREE.MeshBasicMaterial({color:"#343943"}));
              inner.rotation.y = Math.PI;
              inner.position.set(-islandCx,islandCy,plateZ-.01);
              phone.add(inner);
            }
          }
        }
        // Une seule texture d'optique pour tous les objectifs, y compris les petites lentilles.
        const optic = document.createElement("canvas");
        optic.width=optic.height=128;
        const ctx = optic.getContext("2d")!;
        const coating = ctx.createRadialGradient(64,64,0,64,64,64);
        for (const [stop,tone] of [[0,"#050911"],[.28,"#02050a"],[.34,"#254157"],[.39,"#0a1221"],[.53,"#122132"],[.62,"#060910"],[.81,"#0d131e"],[.87,"#303544"],[.92,"#070b10"],[1,"#010206"]] as const)
          coating.addColorStop(stop,tone);
        ctx.fillStyle=coating;
        ctx.fillRect(0,0,128,128);
        for (const [x,y,r,tone] of [[43,38,26,"#8acaffae"],[84,82,17,"#477ac37a"],[50,48,7,"#defaffef"]] as const) {
          const light=ctx.createRadialGradient(x,y,0,x,y,r);
          light.addColorStop(0,tone);
          light.addColorStop(1,"transparent");
          ctx.fillStyle=light;
          ctx.fillRect(0,0,128,128);
        }
        const lensTex = new THREE.CanvasTexture(optic);
        lensTex.colorSpace=THREE.SRGBColorSpace;
        const lensMat = new THREE.MeshBasicMaterial({map:lensTex,toneMapped:false});
        if (pixel) panel(ext.x+2.35*lensR,2.32*lensR,1.16*lensR,-t/2-.135,dark,-groupCx,islandCy);
        const ringMat = new THREE.MeshPhysicalMaterial({ color: rugged ? "#fa501b" : "#9a9ca2", metalness: rugged ? .28 : 1, roughness: 0.25 });
        const zBase = L.island === "none" ? -t / 2 - .015 : plateZ;
        const inset = circular && L.dark;
        const rise = inset ? .018 : .16;
        for (const [ox, oy] of offs) {
          const bx = groupCx + ox, by = islandCy + oy;
          const r = xiaomi15 ? lensR*(oy>0 ? 1.21 : Math.abs(ox)<.5 ? 1.17 : .88) : ultra && ox > 0 ? lensR*.65 : plusIsland && ox > 0 ? lensR*.6 : lensR;
          const ring = new THREE.Mesh(new THREE.CylinderGeometry(r,r,rise,48), pixel || inset ? dark : ringMat);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(-bx, by, zBase - rise/2);
          const glass = new THREE.Mesh(new THREE.CircleGeometry(r * 0.91, 40), lensMat);
          glass.rotation.y = Math.PI;
          glass.position.set(-bx, by, zBase - rise - .005);
          phone.add(ring, glass);
          if (xiaomi15 && oy>0) {
            const prism = new THREE.MeshBasicMaterial({color:"#101a29"});
            panel(r*1.35,r*1.04,.12,zBase-.03,prism,-bx,by);
            const window = panel(r*1.17,r*.88,.09,zBase-.035,lensMat,-bx,by);
            const coords=window.geometry.attributes.uv;
            for(let i=0;i<coords.count;i++) coords.setXY(i,.5+coords.getX(i)/(1.17*r),.5+coords.getY(i)/(.88*r));
          }
        }
        const flash = new THREE.Mesh(new THREE.CircleGeometry(lensR * 0.28, 20), new THREE.MeshBasicMaterial({ color: "#f3efe2" }));
        flash.rotation.y = Math.PI;
        const flashInGrid = arrange === "grid" && n === 3;
        // Galaxy A33/A53 : petit objectif à droite, flash juste en dessous.
        const side4 = plusIsland ? offs[3] : null;
        if (side4) flash.scale.setScalar(1.35);
        const fx = side4 ? groupCx + side4[0] : apple && (pro || diagonal) ? (L.island === "bar" ? barW/2-.6 : groupCx+.8) : ultra ? groupCx+ext.x/2 : L.island === "bar" ? barW / 2 - w * 0.1 : L.island === "circle" ? islandCx + iw * 0.3 : flashInGrid ? groupCx - 0.5 * gap : groupCx + ext.x / 2 + lensR * 1.9;
        const fy = side4 ? islandCy + side4[1] - gap * .78 : apple && (pro || diagonal) ? islandCy+ih/2-.48 : ultra ? islandCy-.4 : L.island === "bar" ? islandCy : L.island === "circle" ? islandCy - iw * 0.3 : flashInGrid ? islandCy - 0.5 * gap : islandCy + ext.y / 2;
        // Flash posé sur l'îlot s'il tombe dans ses limites (sinon il serait caché dessous), sinon sur la coque.
        const onIsland = L.island === "bar" || L.island === "circle" || (L.island !== "none" && Math.abs(fx - islandCx) < iw / 2 && Math.abs(fy - islandCy) < ih / 2);
        if (xiaomi15) {
          const y = islandCy+ih*.395;
          panel(.75,.35,.175,plateZ-.016,new THREE.MeshBasicMaterial({color:"#555149"}),0,y);
          panel(.63,.245,.122,plateZ-.024,flash.material,0,y);
          panel(.23,.215,.105,plateZ-.03,new THREE.MeshBasicMaterial({color:"#ffd896"}),.185,y);
          flash.geometry.dispose();
        } else {
          flash.position.set(-fx, fy, (onIsland ? plateZ : -t/2) - .018);
          phone.add(flash);
        }
        if (apple && pro) panel(.55,.55,.275,zBase-.012,dark,-fx,islandCy-ih/2+.48);
        if (ultra) panel(.58,.58,.29,zBase-.015,dark,-fx,islandCy+gap*1.25);
        if (rugged) {
          const grip = new THREE.MeshStandardMaterial({color:"#22252a",roughness:.82});
          for (let i=0;i<4;i++) {
            const y = h*(.19-i*.175);
            panel(w*.87,h*.155,.19,-t/2-.012,grip,0,y);
            for(let j=-9;j<=9;j++) {
              const rib = panel(.065,h*.155,.03,-t/2-.018,dark,j*w*.037,y);
              rib.rotation.z = .49;
            }
          }
          const action = new THREE.Mesh(new RoundedBoxGeometry(.13,1.65,t*.45,3,.05),new THREE.MeshBasicMaterial({ color: "#e35231" }));
          action.position.set(-w/2-.04,h*.13,0);
          phone.add(action);
        }
        if (id.startsWith("nothing-phone-")) {
          const trace = new THREE.MeshBasicMaterial({color:"#bec7d7"});
          const coil = new THREE.Mesh(new THREE.RingGeometry(w*.29,w*.305,64,1,.24,5.72),trace);
          coil.position.set(0,-h*.055,-t/2-.014);
          coil.rotation.y = Math.PI;
          phone.add(coil);
          if (id === "nothing-phone-3" || id === "nothing-phone-4a-pro") {
            const z = id.endsWith("pro") ? -.15 : -.02;
            panel(1.76,1.76,.88,-t/2+z,dark,-w*.31,islandCy);
            for(let i=-2;i<=2;i++) panel(.09,.09,.045,-t/2+z-.01,trace,-w*.31+i*.16,islandCy);
          }
        }
        if (id.startsWith("xiaomi-18-pro")) {
          panel(w*.38,ih-.34,.48,zBase-.025,dark,-w*.2,islandCy);
        }

        // Boutons latéraux.
        const keys = apple ? [[1,.14,1.65],[-1,.19,1.04],[-1,.095,1.04],[-1,.29,.62]] :
          pixel ? [[1,.22,1],[1,.06,2.1]] : [[1,.2,2.15],[1,.045,1.12]];
        for (const [side,y,len] of keys) {
          const key = new THREE.Mesh(new RoundedBoxGeometry(.11,len,t*.4,3,.05),bodyMat);
          key.position.set(side*(w/2+.035),h*y,0);
          phone.add(key);
        }
        const port = new THREE.Mesh(new RoundedBoxGeometry(.92,.04,.27,2,.02),dark);
        port.position.y = -h/2;
        if (!flip) phone.add(port);
        scene.add(assembly);

        const camera = new THREE.PerspectiveCamera(30, W() / H());
        let folded = 0, animation = 0;
        draw.current = () => {
          assembly.rotation.y = angle.current;
          if (hinged) {
            pivot.rotation.set(flip ? -folded*Math.PI : 0, book ? folded*Math.PI : 0, 0);
            const shift = (1-Math.cos(folded*Math.PI))/2;
            const dx = book ? w/2 : 0, dy = flip ? h/2 : 0;
            phone.position.set(dx*(1-shift),dy*(1-shift),0);
            pivot.position.set(-dx*shift,-dy*shift,t/2+.02);
          }
          const viewH = flip ? h*(2-folded) : h;
          const viewW = book ? w*(2-folded) : w;
          camera.position.z = Math.max(viewH,viewW/camera.aspect)*2.32 + (hinged ? Math.sin(folded*Math.PI)*4 + folded : 0);
          // Le verre et le cadre noir sont séparés de 0,002 unité. Resserrer
          // la plage de profondeur évite leur scintillement pendant la rotation.
          // Garder de la marge pour la charnière et le bloc photo.
          const near = camera.position.z * 0.4;
          if (camera.near !== near) {
            camera.near = near;
            camera.far = camera.position.z * 1.6;
            camera.updateProjectionMatrix();
          }
          renderer.render(scene,camera);
        };
        foldTo.current = close => {
          cancelAnimationFrame(animation);
          const from = folded, to = Number(close), start = performance.now();
          const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          const animate = (now: number) => {
            const u = reduce ? 1 : Math.max(0, Math.min(1, (now-start)/650));
            folded = from+(to-from)*u*u*(3-2*u);
            draw.current();
            if (u<1) animation = requestAnimationFrame(animate);
          };
          animate(start);
        };
        setColor.current = (hex: string) => {
          bodyMat.color.set(hex);
          backMat.color.set(hex);
          if (tintIsland) tintBar(hex);
          draw.current();
        };
        const resize = () => {
          if (!W() || !H()) return;
          renderer.setSize(W(), H());
          camera.aspect = W()/H();
          camera.updateProjectionMatrix();
          draw.current();
        };
        const ro = new ResizeObserver(resize);
        const lost = () => setState("erreur");
        cleanup = () => {
          cancelAnimationFrame(animation);
          foldTo.current = () => {};
          draw.current = () => {};
          setColor.current = () => {};
          ro.disconnect();
          renderer.domElement.removeEventListener("webglcontextlost",lost);
          lighting.dispose();
          scene.traverse((o) => {
            const m = o as T.Mesh;
            if (m.geometry) m.geometry.dispose();
            const mat = m.material as T.Material | T.Material[] | undefined;
            if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
          });
          lensTex.dispose(); coverTex?.dispose(); screenTex.dispose(); renderer.dispose(); renderer.domElement.remove();
        };
        renderer.domElement.addEventListener("webglcontextlost",lost);
        ro.observe(el);
        resize();
        setState("pret");
      } catch {
        if (!disposed) setState("erreur");
      }
    })();
    return () => { disposed = true; cleanup(); };
  }, [p.active]); // eslint-disable-line react-hooks/exhaustive-deps -- galerie remontée par modèle
  useEffect(() => {
    if (state === "erreur") p.onFail();
  }, [state, p]);

  const rotate = (value: number) => {
    angle.current = value;
    if (!p.active) p.onActive(true);
    draw.current();
  };

  const pick = (i: number) => { setColorState(i); setColor.current(p.swatches[i].hex); };
  const dims = `${p.heightMm.toLocaleString("fr-FR")} × ${p.widthMm.toLocaleString("fr-FR")} × ${p.thicknessMm.toLocaleString("fr-FR")} mm`;

  return (
    <div>
      <div className="relative select-none cursor-grab active:cursor-grabbing touch-pan-y overflow-hidden cut"
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          const initial = p.photoView === "dos" ? Math.PI : p.photoView === "profil" ? Math.PI/2 : 0;
          gesture.current = { id:e.pointerId,x:e.clientX,y:e.clientY,start:p.active ? angle.current : initial };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          const g = gesture.current;
          if (!g || g.id !== e.pointerId) return;
          const dx = e.clientX-g.x, dy = e.clientY-g.y;
          if (Math.abs(dx)<5 && Math.abs(dy)<5) return;
          if (Math.abs(dy)>Math.abs(dx)) { gesture.current=null; return; }
          rotate(g.start + dx * Math.PI * 1.65 / e.currentTarget.clientWidth);
        }}
        onPointerUp={e => {
          const g = gesture.current;
          gesture.current=null;
          if (!p.onSnap || !g || g.id!==e.pointerId || hinged || Math.abs(e.clientX-g.x)<12 || color!==0) return;
          const facing = Math.cos(angle.current);
          if (Math.abs(facing) < .96) return;
          p.onSnap(facing>0 ? "face" : "dos");
          setState("chargement");
          p.onActive(false);
        }}
        onLostPointerCapture={() => { gesture.current=null; }}
        onPointerCancel={() => { gesture.current=null; }}>
        <div className={p.active && state==="pret" ? "invisible" : ""}>{p.children}</div>
        {p.active && <div ref={host} role="img" aria-label={elide(`Maquette 3D du ${p.name}`)}
          className={`absolute inset-0 phone-studio ${state==="pret" ? "" : "opacity-0"}`} />}
        <span className="pointer-events-none absolute bottom-2 right-3 rounded-full bg-black/70 text-white text-xs px-3 py-1">
          {p.active ? state==="pret" ? "Maquette 3D" : "Chargement 3D…" : "↔ Glisse pour tourner"}
        </span>
      </div>
      <div className="mt-3 grid grid-flow-col auto-cols-fr gap-1 [&>button]:px-1" role="group" aria-label="Vue du téléphone">
        {p.active && p.photoView !== undefined && <button type="button" className="btn btn-ghost min-h-[44px] text-sm" onClick={()=>{
          setClosed(false); setState("chargement"); angle.current=0; p.onActive(false);
        }}>Photo</button>}
        {(["Face","Dos","Profil"] as const).map((view,i) => (
          <button key={view} type="button" onClick={()=>rotate([0,Math.PI,Math.PI/2][i])}
            className="btn btn-ghost min-h-[44px] text-sm">{view}</button>
        ))}
      </div>
      {p.active && state==="pret" && <>
        {hinged && <button type="button" className="btn btn-ghost w-full mt-2 min-h-[44px]" onClick={()=>{
          setClosed(!closed);
          foldTo.current(!closed);
        }}>{closed ? "Déplier le téléphone" : "Plier le téléphone"}</button>}
        <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Coloris">
          {p.swatches.map((s,i)=>(
            <button key={s.name} type="button" aria-pressed={i===color} onClick={()=>pick(i)}
              className={`flex items-center gap-2 px-3 min-h-[44px] border rounded-full text-xs font-semibold ${i===color ? "border-red" : "border-line"}`}>
              <span aria-hidden className="w-5 h-5 rounded-full border border-text/25" style={{background:s.hex}}/>{s.name}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted mt-2">
          {p.approximate ? "Proportions indicatives" : p.shape.source ? <a href={p.shape.source} target="_blank" rel="noopener noreferrer" className="underline">{dims}</a> : dims}
          {hinged && " (ouvert)"}{" · "}{p.shape.supported ? "Maquette simplifiée" : "Illustration 3D générique, bloc photo indicatif"}, détails et teintes {p.officialColors ? "approximatifs" : "indicatifs"}.
        </p>
      </>}
    </div>
  );
}
