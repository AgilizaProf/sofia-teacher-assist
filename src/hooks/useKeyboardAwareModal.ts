import { useEffect, type RefObject } from "react";

/**
 * Adjusts a scrollable modal container so its footer stays visible above
 * the on-screen keyboard on mobile browsers (uses visualViewport API).
 *
 * - Caps the modal height to the visible viewport when the keyboard is open.
 * - Scrolls the focused input/textarea into view above the keyboard.
 * - Marks the modal with data-teclado="aberto" while the keyboard is open, so
 *   the stylesheet can hide what is not the field being typed in.
 */
export function useKeyboardAwareModal(
  modalRef: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    const el = modalRef.current;
    if (!vv || !el) return;

    const mostrar = (campo: HTMLElement) => {
      try {
        campo.scrollIntoView({ block: "center", behavior: "smooth" });
      } catch {
        campo.scrollIntoView();
      }
    };
    const ehCampo = (alvo: Element | null): alvo is HTMLElement =>
      !!alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.tagName === "SELECT");

    let tecladoAberto = false;
    const apply = () => {
      const node = modalRef.current;
      if (!node) return;
      // Limit the modal to the visible viewport height so the footer can't
      // be pushed off-screen by the on-screen keyboard.
      node.style.maxHeight = `${Math.floor(vv.height)}px`;
      // Keyboard open: the visible part of the screen is much shorter than the
      // page (zooming in is not the keyboard, hence the scale).
      const aberto = vv.height * (vv.scale || 1) < window.innerHeight - 120;
      if (aberto === tecladoAberto) return;
      tecladoAberto = aberto;
      if (aberto) node.setAttribute("data-teclado", "aberto");
      else node.removeAttribute("data-teclado");
      // The modal has just changed size: bring the field being typed in back
      // to the middle of what is visible.
      const emFoco = document.activeElement;
      if (aberto && ehCampo(emFoco) && node.contains(emFoco)) {
        requestAnimationFrame(() => mostrar(emFoco));
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!ehCampo(target)) return;
      // Wait a frame for the keyboard to start opening and viewport to settle.
      setTimeout(() => mostrar(target), 250);
    };

    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    el.addEventListener("focusin", onFocusIn);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
      el.removeEventListener("focusin", onFocusIn);
      const node = modalRef.current;
      if (node) {
        node.style.maxHeight = "";
        node.removeAttribute("data-teclado");
      }
    };
  }, [enabled, modalRef]);
}