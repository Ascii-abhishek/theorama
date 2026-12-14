import { canPreload } from "./resources.js";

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
  const stacked = matchMedia("(max-width: 600px)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = opening, page = 0, requested = 0, revision = 0, finishTurn, prepared;

  function placeLeft(leaf) {
    facing.querySelector(".facing-plate")?.remove();
    opening.left.inert = leaf !== opening.left;
    if (leaf !== opening.left) facing.append(leaf);
  }

  function announceSpread({ left, right }, index) {
    const titles = [left, right].map((leaf) => leaf.querySelector("figcaption")?.textContent).filter(Boolean);
    announcement.textContent = `Spread ${index + 1} of ${total}. ${titles.join(". ")}.`;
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
    announceSpread(incoming, index);

    if (reducedMotion.matches || !incoming.right.animate) {
      placeLeft(incoming.left);
      outgoing.right.remove();
      return;
    }
    const board = forward ? outgoing.right : incoming.right;
    board.classList.add("turning-plate");
    if (!forward) placeLeft(incoming.left);
    // The back of the turning leaf carries the facing print across the spine.
    const verso = forward ? incoming.left : outgoing.left;
    verso.classList.add("plate-verso");
    verso.inert = true;
    board.append(verso);
    const axis = stacked.matches ? "rotateX" : "rotateY";
    const animation = board.animate([
      { transform: `${axis}(0deg)` },
      { transform: `${axis}(${stacked.matches ? 180 : -180}deg)` },
    ], {
      duration: stacked.matches ? 470 : 720, easing: "cubic-bezier(.43,.04,.35,1)",
      direction: forward ? "normal" : "reverse", fill: "both",
    });
    finishTurn = () => {
      animation.onfinish = null;
      animation.cancel();
      verso.remove();
      verso.inert = false;
      verso.classList.remove("plate-verso");
      if (forward) placeLeft(verso);
      board.classList.remove("turning-plate");
      outgoing.right.remove();
      finishTurn = undefined;
    };
    animation.onfinish = finishTurn;
  }

  function prepareSpread(index, priority) {
    let spread = opening;
    if (index > 0) {
      const [left, right] = document.importNode(templates[index - 1].content, true).children;
      spread = { left, right };
    }
    const images = [spread.left, spread.right].map((leaf) => leaf.querySelector("img")).filter(Boolean);
    for (const image of images) image.fetchPriority = priority;
    const ready = Promise.all(images.map((image) => image.decode())).then(() => spread);
    return { index, ready, images };
  }

  function warmNextSpread() {
    if (requested !== page || page + 1 >= total || prepared?.index === page + 1 || !canPreload()) return;
    const nextSpread = prepareSpread(page + 1, "low");
    prepared = nextSpread;
    nextSpread.ready.catch(() => {
      if (prepared === nextSpread) prepared = undefined;
    });
  }

  async function turnTo(index) {
    if (index < 0 || index >= total || index === requested) return;
    requested = index;
    const ticket = ++revision;
    stage.setAttribute("aria-busy", String(index !== page));
    if (index === page) {
      announceSpread(visible, page);
      return;
    }
    announcement.textContent = `Opening spread ${index + 1} of ${total}…`;
    try {
      const incoming = prepared?.index === index ? prepared : prepareSpread(index, "high");
      if (incoming === prepared) {
        prepared = undefined;
        for (const image of incoming.images) image.fetchPriority = "high";
      }
      const spread = await incoming.ready;
      if (ticket === revision) {
        show(spread, index);
        warmNextSpread();
      }
    } catch {
      if (ticket !== revision) return;
      requested = page;
      announceSpread(visible, page);
      notice("This artwork couldn’t load.", { type: "error", label: "Retry", run: () => turnTo(index) });
    } finally {
      if (ticket === revision) stage.setAttribute("aria-busy", "false");
    }
  }

  previous.addEventListener("click", () => turnTo(requested - 1));
  next.addEventListener("click", () => turnTo(requested + 1));
  home.addEventListener("click", () => turnTo(0));
  stacked.addEventListener("change", () => finishTurn?.());
  controls.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft" || (stacked.matches && event.key === "ArrowUp")) void turnTo(requested - 1);
    else if (event.key === "ArrowRight" || (stacked.matches && event.key === "ArrowDown")) void turnTo(requested + 1);
    else if (event.key === "Home") void turnTo(0);
    else return;
    event.preventDefault();
  });
  controls.hidden = false;
  void opening.right.querySelector("img").decode().then(warmNextSpread, warmNextSpread);
}
