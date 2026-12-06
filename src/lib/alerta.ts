"use client";
import Swal from "sweetalert2";
import { sonar } from "./sonidos";

// Animaciones y estilo propios (ver globals.css: cb-toast-*, cb-swal-*)
const ANIM_TOAST = { showClass: { popup: "cb-toast-in" }, hideClass: { popup: "cb-toast-out" } };
const ANIM_MODAL = {
  showClass: { popup: "cb-swal-in", backdrop: "cb-swal-fondo-in" },
  hideClass: { popup: "cb-swal-out" },
  customClass: { popup: "cb-swal", confirmButton: "cb-swal-boton", cancelButton: "cb-swal-boton" },
};

// Toast pequeño arriba a la derecha para confirmar acciones.
const Toast = Swal.mixin({
  toast: true,
  position: "top-end",
  showConfirmButton: false,
  timer: 2200,
  timerProgressBar: true,
  customClass: { popup: "cb-toast" },
  ...ANIM_TOAST,
  didOpen: (t) => {
    t.addEventListener("mouseenter", Swal.stopTimer);
    t.addEventListener("mouseleave", Swal.resumeTimer);
  },
});

/** Aviso de éxito (ej: "Cambios guardados"). */
export function avisar(titulo = "Cambios guardados") {
  sonar("ok");
  Toast.fire({ icon: "success", title: titulo });
}

/** Aviso de error. */
export function avisarError(titulo = "Ocurrió un problema") {
  sonar("error");
  Toast.fire({ icon: "error", title: titulo });
}

/** Aviso de validación: le indica al usuario qué dato le falta llenar. */
export function avisarFalta(titulo: string) {
  sonar("aviso");
  Toast.fire({ icon: "warning", title: titulo, timer: 2600 });
}

/** Recordatorio en modal: NO se cierra solo, el usuario debe cerrarlo. */
export function recordatorio(titulo: string, html?: string) {
  sonar("pop");
  return Swal.fire({
    ...ANIM_MODAL,
    icon: "info",
    title: titulo,
    html,
    confirmButtonText: "Entendido",
    confirmButtonColor: "#f59e0b",
  });
}

/** Diálogo de confirmación genérico. Devuelve true si el usuario acepta. */
export async function confirmar(
  titulo: string,
  texto = "",
  confirmText = "Sí",
): Promise<boolean> {
  sonar("pop");
  const r = await Swal.fire({
    ...ANIM_MODAL,
    title: titulo,
    text: texto,
    icon: "question",
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#f59e0b",
    cancelButtonColor: "#a8a29e",
    reverseButtons: true,
  });
  return r.isConfirmed;
}

/** Diálogo de confirmación para eliminar. Devuelve true si el usuario acepta. */
export async function confirmarEliminar(
  texto = "Esta acción no se puede deshacer.",
): Promise<boolean> {
  sonar("aviso");
  const r = await Swal.fire({
    ...ANIM_MODAL,
    title: "¿Eliminar?",
    text: texto,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#e11d48",
    cancelButtonColor: "#a8a29e",
    reverseButtons: true,
  });
  return r.isConfirmed;
}
