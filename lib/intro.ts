export const INTRO_KEY = "eldivan-intro-visto";
/**
 * Se ejecuta antes de pintar la portada: muestra la bienvenida solo la primera vez en la sesión y nunca
 * a quien pidió reducir el movimiento. Sin JavaScript, la bienvenida no aparece.
 */
export const introScript = `try{if(!sessionStorage.getItem("${INTRO_KEY}")&&!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("intro-on")}catch(e){}`;
