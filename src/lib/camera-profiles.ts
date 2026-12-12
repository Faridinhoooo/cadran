import type { CameraLayout } from "./camera-layout";

// Silhouettes de dessin. Les anneaux visibles comprennent parfois un décor ou un capteur.
// Ne jamais en déduire le nombre de caméras pour le comparateur.
type Profile = [CameraLayout["island"], CameraLayout["arrange"], number, CameraLayout["position"]?, boolean?];
const profiles = new Map<string, Profile>();
function group(ids: string, ...profile: Profile) {
  for (const id of ids.split(" ")) profiles.set(id, profile);
}

group("xiaomi-14 xiaomi-15 xiaomi-17 xiaomi-14t xiaomi-14t-pro xiaomi-15t xiaomi-15t-pro xiaomi-17t xiaomi-17t-pro", "square","grid",3,"tl",true);
group("xiaomi-14-ultra xiaomi-15-ultra", "circle","grid",4,"tc",true);
group("xiaomi-17-ultra vivo-x300-pro vivo-x300-ultra","circle","ring",3,"tc",true);
group("xiaomi-18-pro xiaomi-18-pro-max poco-f8-pro poco-f8-ultra","bar","triangle",3,"tl",true);
group("redmi-note-14 redmi-note-14-5g realme-gt-7-pro oneplus-15 oneplus-15r sony-xperia-1-viii asus-zenfone-12-ultra","square","grid",3);
group("redmi-note-14-pro redmi-note-14-pro-5g redmi-note-14-pro-plus-5g redmi-note-15 redmi-note-15-5g redmi-note-15-pro poco-x7 poco-m8 poco-m8-pro","square","grid",3,"tc");
group("redmi-note-17-pro-max-5g redmi-note-17 redmi-17 redmi-15c-5g poco-c85 realme-14-5g realme-14t-5g realme-gt-7t realme-gt-7 honor-400-smart-5g honor-400 honor-400-lite oppo-a6k","square","column",2);
group("redmi-15 sony-xperia-1-vii","pill-v","column",3);
group("redmi-a5 poco-c81-pro poco-x8-pro-max poco-f7 oneplus-nord-5 oneplus-nord-ce5 samsung-galaxy-a07","pill-v","column",2);
group("redmi-17c-5g sony-xperia-10-vii sony-xperia-10-viii oppo-a7-pro-5g","pill-h","row",2);
group("poco-x7-pro realme-gt-6t realme-note-50 samsung-galaxy-a06 samsung-galaxy-xcover7-pro","none","column",2);
group("samsung-galaxy-xcover7","none","column",1);
group("realme-gt-6 nothing-phone-3a-lite","none","column-plus",3);
group("poco-f7-pro poco-f7-ultra","circle","grid",3,"tl",true);
group("oneplus-13 oneplus-13r","circle","grid",3);
group("honor-magic7-lite honor-magic8-lite","circle","ring",2,"tc");
group("honor-magic7-pro honor-magic8-pro honor-magic-v5 honor-magic-v6 realme-12-plus-5g realme-12-pro-plus-5g","circle","ring",3,"tc",true);
group("honor-600-pro nothing-phone-4a-pro","bar","triangle",3);
group("honor-600 realme-16-5g","bar","row",2);
group("nothing-phone-3","none","triangle",3);
group("nothing-phone-3a nothing-phone-4a","pill-h","row",3,"tc",true);
group("nothing-phone-3a-pro","circle","triangle",3,"tc",true);
group("nothing-phone-4b","pill-v","column",2);
group("xiaomi-mix-flip samsung-galaxy-z-flip4 samsung-galaxy-z-flip8","none","column",2);
group("samsung-galaxy-z-flip5 samsung-galaxy-z-flip6 samsung-galaxy-z-flip7 samsung-galaxy-z-flip7-fe","none","row",2);
group("samsung-galaxy-z-fold8","pill-v","column",2);
group("samsung-galaxy-z-fold4 samsung-galaxy-z-fold5 samsung-galaxy-z-fold6 samsung-galaxy-z-fold7 samsung-galaxy-z-fold8-ultra","pill-v","column",3);
group("google-pixel-9-pro-fold google-pixel-10-pro-fold google-pixel-11-pro-fold","square","grid",3,"tl",true);
group("google-pixel-6a google-pixel-7a google-pixel-8a","bar","row",2,"tl",true);
group("google-pixel-fold","bar","row",3,"tl",true);
group("google-pixel-9a google-pixel-10a","pill-h","row",2,"tl",true);
group("samsung-galaxy-a14 samsung-galaxy-a14-5g samsung-galaxy-a15 samsung-galaxy-a15-5g samsung-galaxy-a16 samsung-galaxy-a16-5g samsung-galaxy-a25-5g samsung-galaxy-a34-5g samsung-galaxy-a35-5g samsung-galaxy-a54-5g samsung-galaxy-a55-5g samsung-galaxy-a05s","none","column",3);
group("samsung-galaxy-a33-5g samsung-galaxy-a53-5g","square","column-plus",4);
group("samsung-galaxy-s21-fe-5g samsung-galaxy-s26 samsung-galaxy-s26-plus","pill-v","column",3);
group("samsung-galaxy-s25-edge","pill-v","column",2);

export function cameraProfile(id: string): CameraLayout | undefined {
  const profile = profiles.get(id);
  if (!profile) return;
  const [island,arrange,rings,position="tl",dark=false] = profile;
  const drop = /^(samsung-galaxy-(a(0|1|33|34)|xcover)|realme-note-50|redmi-a5|poco-c81)/.test(id);
  return {island,arrange,rings,position,dark,front: drop ? "drop" : "punch",verified:null};
}
