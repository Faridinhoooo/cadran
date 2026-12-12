export const KEY = "pickjust-theme";
/** Script posé dans <head> : applique le choix enregistré avant le premier affichage (pas de flash blanc). */
export const themeInitScript = `try{var t=localStorage.getItem("${KEY}");document.documentElement.dataset.theme=t==="light"?"light":"dark"}catch(e){document.documentElement.dataset.theme="dark"};document.querySelector('meta[name="theme-color"]')?.setAttribute("content",document.documentElement.dataset.theme==="light"?"#fafafa":"#060810")`;
