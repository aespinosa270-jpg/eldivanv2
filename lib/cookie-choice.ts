export const COOKIE_CHOICE_KEY = "eldivan-cookie-choice";
/** Antes de pintar: marca la página si aún no hay elección de cookies, para mostrar el aviso desde el primer cuadro. */
export const cookieChoiceScript = `try{if(localStorage.getItem("${COOKIE_CHOICE_KEY}")===null)document.documentElement.classList.add("cookie-pending")}catch(e){}`;
