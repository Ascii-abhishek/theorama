export function mountHeroBook(book, notice) {
  const stage = book.querySelector(".atlas-plates");
  const first = stage.querySelector("figure");
  const pages = [first, ...stage.querySelectorAll("template")];
  const controls = book.querySelector(".plate-controls");
  const previous = controls.querySelector(".plate-prev");
  const next = controls.querySelector(".plate-next");
  const home = controls.querySelector(".plate-home");
  const number = controls.querySelector(".plate-number");
  const announcement = controls.querySelector(".plate-announcement");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = first, page = 0, requested = 0, revision = 0, finishTurn;

  function show(incoming, index) {
    finishTurn?.();
    const outgoing = visible;
    const forward = index > page;
    visible = incoming;
    page = index;
    stage.prepend(incoming);
    outgoing.setAttribute("aria-hidden", "true");
    incoming.removeAttribute("aria-hidden");
    const focused = document.activeElement;
    previous.disabled = index === 0;
    home.hidden = index === 0;
    next.disabled = index === pages.length - 1;
    if (focused === next && next.disabled) previous.focus({ preventScroll: true });
    if ((focused === previous || focused === home) && previous.disabled) next.focus({ preventScroll: true });
    number.textContent = `${index + 1} / ${pages.length}`;
    announcement.textContent = `Artwork ${index + 1} of ${pages.length}. ${incoming.querySelector("figcaption").textContent}.`;

    if (reducedMotion.matches || !incoming.animate) {
      outgoing.remove();
      return;
    }
    const board = forward ? outgoing : incoming;
    board.classList.add("turning-plate");
    // The back of a rigid leaf lands on the facing title page in the two-page layout.
    const spread = matchMedia("(min-width: 601px)").matches;
    let verso;
    if (spread) {
      verso = book.querySelector(".intro-copy").cloneNode(true);
      verso.classList.add("plate-verso");
      verso.inert = true;
      verso.setAttribute("aria-hidden", "true");
      for (const node of verso.querySelectorAll("[id]")) node.removeAttribute("id");
      board.append(verso);
    }
    const animation = board.animate([
      { transform: "rotateY(0deg)" },
      { transform: `rotateY(${spread ? -180 : -90}deg)` },
    ], {
      duration: spread ? 720 : 470, easing: "cubic-bezier(.43,.04,.35,1)",
      direction: forward ? "normal" : "reverse", fill: "both",
    });
    finishTurn = () => {
      animation.onfinish = null;
      animation.cancel();
      verso?.remove();
      board.classList.remove("turning-plate");
      outgoing.remove();
      finishTurn = undefined;
    };
    animation.onfinish = finishTurn;
  }

  async function turnTo(index) {
    if (index < 0 || index >= pages.length || index === requested) return;
    requested = index;
    const ticket = ++revision;
    stage.setAttribute("aria-busy", String(index !== page));
    if (index === page) return;
    const incoming = index === 0 ? first : document.importNode(pages[index].content.firstElementChild, true);
    try {
      await incoming.querySelector("img").decode();
      if (ticket === revision) show(incoming, index);
    } catch {
      if (ticket !== revision) return;
      requested = page;
      notice("This artwork couldn’t load.", { type: "error", label: "Retry", run: () => turnTo(index) });
    } finally {
      if (ticket === revision) stage.setAttribute("aria-busy", "false");
    }
  }

  previous.addEventListener("click", () => turnTo(requested - 1));
  next.addEventListener("click", () => turnTo(requested + 1));
  home.addEventListener("click", () => turnTo(0));
  controls.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft") void turnTo(requested - 1);
    else if (event.key === "ArrowRight") void turnTo(requested + 1);
    else if (event.key === "Home") void turnTo(0);
    else return;
    event.preventDefault();
  });
  controls.hidden = false;
}
