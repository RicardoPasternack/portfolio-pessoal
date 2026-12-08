const stage = document.querySelector(".lista-projetos");
const cards = [...stage.querySelectorAll(".projeto")];
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const hand = stage.querySelector(".indicador-projetos");
let selected = cards[1];
let scrollYBefore = window.scrollY;
let scrollDistance = 0;
let drag;
let angle = 0;
let previous = performance.now();

export function turnProject(direction) {
    if (motion.matches || !direction) return;
    const visible = cards.filter(card => !card.hidden);
    if (!visible.length) return;
    const index = visible.indexOf(selected);
    selected = visible[(Math.max(0, index) + Math.sign(direction) + visible.length) % visible.length];
}

export function selectProject(x, y) {
    if (motion.matches) return undefined;
    return document.elementFromPoint(x, y)?.closest(".lista-projetos .projeto");
}

export function holdProject(card) {
    if (card && !card.hidden) selected = card;
}

window.addEventListener("scroll", () => {
    const delta = window.scrollY - scrollYBefore;
    scrollYBefore = window.scrollY;
    const rect = stage.getBoundingClientRect();
    if (rect.top >= innerHeight * .82 || rect.bottom <= innerHeight * .18) {
        scrollDistance = 0;
        return;
    }
    scrollDistance += delta;
    if (Math.abs(scrollDistance) >= 110) {
        turnProject(scrollDistance);
        scrollDistance = 0;
    }
}, {passive:true});

stage.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest("a,button")) return;
    drag = {id:event.pointerId, x:event.clientX};
});
window.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const delta = drag.x - event.clientX;
    if (Math.abs(delta) < 45) return;
    turnProject(delta);
    drag.x = event.clientX;
});
for (const type of ["pointerup", "pointercancel"]) {
    window.addEventListener(type, () => { drag = undefined; });
}

function animate(now) {
    const elapsed = Math.min(40, now - previous);
    previous = now;
    if (!motion.matches) {
        const area = stage.getBoundingClientRect();
        if (area.bottom > 0 && area.top < innerHeight) {
            angle += elapsed / 5700;
            const visible = cards.filter(card => !card.hidden);
            if (!visible.includes(selected)) selected = visible[0];
            const handRect = hand.getBoundingClientRect();
            const pivotX = handRect.left - area.left + handRect.width * .29;
            const pivotY = handRect.top - area.top + handRect.height * .012;
            visible.forEach((card, index) => {
                const orbit = angle + index * Math.PI;
                const depth = (1 + Math.sin(orbit)) / 2;
                const active = card === selected;
                card.classList.toggle("projeto-pinçado", active);
                card.style.setProperty("--x", (active ? pivotX : area.width * (.72 + .15 * Math.cos(orbit))) + "px");
                card.style.setProperty("--y", (active ? pivotY : area.height * (.52 + .27 * Math.sin(orbit))) + "px");
                card.style.setProperty("--size", active ? 1 : .34 + depth * .27);
                card.style.setProperty("--tilt", active ? Math.sin(angle * 7) * 4 + "deg" : Math.cos(orbit) * 19 + "deg");
                card.style.zIndex = active ? 5 : Math.round(depth * 2) + 1;
            });
        }
    }
    requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
