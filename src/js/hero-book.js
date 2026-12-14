export function mountHeroBook(book, notice) {
  const stage = book.querySelector(".atlas-plates");
  const facing = book.querySelector(".atlas-facing");
  const opening = { left: facing.querySelector(".intro-copy"), right: stage.querySelector("figure") };
  const templates = [...stage.querySelectorAll("template")];
  const total = templates.length + 1;
  const controls = book.querySelector(".plate-controls");
  const previous = controls.querySelector(".plate-prev");
  const next = controls.querySelector(".plate-next");
  const home = controls.querySelector(".plate-home");
  const number = controls.querySelector(".plate-number");
  const announcement = controls.querySelector(".plate-announcement");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = opening, page = 0, requested = 0, revision = 0, finishTurn;

  function placeLeft(leaf) {
    facing.querySelector(".facing-plate")?.remove();
    opening.left.inert = leaf !== opening.left;
    if (leaf !== opening.left) facing.append(leaf);
  }

  function show(incoming, index) {
    finishTurn?.();
    const outgoing = visible;
    const forward = index > page;
    visible = incoming;
    page = index;
    stage.prepend(incoming.right);
    outgoing.right.setAttribute("aria-hidden", "true");
    incoming.right.removeAttribute("aria-hidden");
    const focused = document.activeElement;
    previous.disabled = index === 0;
    home.hidden = index === 0;
    next.disabled = index === total - 1;
    if (focused === next && next.disabled) previous.focus({ preventScroll: true });
    if ((focused === previous || focused === home) && previous.disabled) next.focus({ preventScroll: true });
    number.textContent = `${index + 1} / ${total}`;
    const titles = [incoming.left, incoming.right]
      .map((leaf) => leaf.querySelector("figcaption")?.textContent).filter(Boolean);
    announcement.textContent = `Spread ${index + 1} of ${total}. ${titles.join(". ")}.`;

    if (reducedMotion.matches || !incoming.right.animate) {
      placeLeft(incoming.left);
      outgoing.right.remove();
      return;
    }
    const board = forward ? outgoing.right : incoming.right;
    board.classList.add("turning-plate");
    const sideBySide = matchMedia("(min-width: 601px)").matches;
    if (!forward || !sideBySide) placeLeft(incoming.left);
    let verso;
    if (sideBySide) {
      // The turning board carries the actual print to or from the facing page.
      verso = forward ? incoming.left : outgoing.left;
      verso.classList.add("plate-verso");
      verso.inert = true;
      board.append(verso);
    }
    const animation = board.animate([
      { transform: "rotateY(0deg)" },
      { transform: `rotateY(${sideBySide ? -180 : -90}deg)` },
    ], {
      duration: sideBySide ? 720 : 470, easing: "cubic-bezier(.43,.04,.35,1)",
      direction: forward ? "normal" : "reverse", fill: "both",
    });
    finishTurn = () => {
      animation.onfinish = null;
      animation.cancel();
      if (verso) {
        verso.remove();
        verso.inert = false;
        verso.classList.remove("plate-verso");
        if (forward) placeLeft(verso);
      }
      board.classList.remove("turning-plate");
      outgoing.right.remove();
      finishTurn = undefined;
    };
    animation.onfinish = finishTurn;
  }

  async function turnTo(index) {
    if (index < 0 || index >= total || index === requested) return;
    requested = index;
    const ticket = ++revision;
    stage.setAttribute("aria-busy", String(index !== page));
    if (index === page) return;
    let incoming = opening;
    if (index > 0) {
      const [left, right] = document.importNode(templates[index - 1].content, true).children;
      incoming = { left, right };
    }
    try {
      await Promise.all([incoming.left, incoming.right].map((leaf) => leaf.querySelector("img")?.decode()));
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
