const stage = document.querySelector(".lista-projetos");
const cards = [...stage.querySelectorAll(".projeto")];
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let selected;
let point;
let angle = 0;
let previous = performance.now();

export function selectProject(x, y) {
    if (motion.matches) return undefined;
    return document.elementFromPoint(x, y)?.closest(".lista-projetos .projeto");
}

export function holdProject(card, x, y) {
    selected = card?.hidden ? undefined : card;
    point = selected ? { x, y } : undefined;
}

function animate(now) {
    const elapsed = Math.min(40, now - previous);
    previous = now;
    if (!motion.matches) {
        const area = stage.getBoundingClientRect();
        if (area.bottom > 0 && area.top < innerHeight) {
            angle += elapsed / 4200;
            const visible = cards.filter(card => !card.hidden);
            const radius = Math.max(0, (area.width - (visible[0]?.offsetWidth ?? 0)) * .46);
            stage.style.setProperty("--wheel", angle + "rad");
            visible.forEach((card, index) => {
                const orbit = angle + index * 2 * Math.PI / visible.length;
                const depth = (1 + Math.sin(orbit)) / 2;
                const active = card === selected && point;
                const x = active ? point.x - area.left - area.width / 2
                    : visible.length > 1 ? Math.cos(orbit) * radius : 0;
                const y = active ? point.y - area.top - area.height / 2
                    : visible.length > 1 ? Math.sin(orbit) * Math.min(105, area.width * .18) : 0;
                card.classList.toggle("projeto-pinçado", Boolean(active));
                card.style.setProperty("--x", x + "px");
                card.style.setProperty("--y", y + "px");
                card.style.setProperty("--size", active ? 1 : .57 + depth * .22);
                card.style.setProperty("--tilt", active ? "0deg" : Math.cos(orbit) * 13 + "deg");
                card.style.zIndex = active ? 9 : Math.round(depth * 5);
            });
        }
    }
    requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
