const ns = "http://www.w3.org/2000/svg";
const size = 192;

function svg(tag, attributes) {
    const element = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
}

// Red and green encode inverse sampling offsets. A neutral pixel leaves the page intact.
function textures() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const offsets = ctx.createImageData(size, size);
    const light = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const dx = (x + 0.5) / size * 2 - 1;
            const dy = (y + 0.5) / size * 2 - 1;
            const radius = Math.hypot(dx, dy);
            const falloff = Math.max(0, 1 - radius) ** 2;
            const angle = Math.atan2(dx, dy);
            const fold = Math.cos(9 * angle + radius * 2);
            const ridge = Math.max(0, 1 - Math.abs(angle) / 1.65) * falloff;
            const i = (y * size + x) * 4;
            offsets.data.set([128 - 255 * dx * falloff, 128 + 255 * (.29 - dy) * falloff, 0, 255], i);
            const tone = fold > 0 ? 255 : 0;
            light.data.set([tone, tone, tone, Math.abs(fold) ** 3 * ridge * 85], i);
        }
    }
    ctx.putImageData(offsets, 0, 0);
    const map = canvas.toDataURL();
    ctx.putImageData(light, 0, 0);
    return [map, canvas.toDataURL()];
}

export function createRelief() {
    const root = svg("svg", {width:0, height:0, "aria-hidden":"true"});
    root.style.position = "fixed";
    const filter = svg("filter", {id:"relevo-pinca", primitiveUnits:"userSpaceOnUse", "color-interpolation-filters":"sRGB"});
    const [offsets, highlights] = textures();
    const map = svg("feImage", {href: offsets});
    const displacement = svg("feDisplacementMap", {in:"SourceGraphic", in2:"field", xChannelSelector:"R", yChannelSelector:"G"});
    const light = svg("feImage", {href: highlights});
    const opacity = svg("feFuncA", {type:"linear"});
    const transfer = svg("feComponentTransfer", {});
    transfer.append(opacity);
    const composite = svg("feComposite", {in2:"surface", operator:"atop"});
    displacement.setAttribute("result","surface");
    filter.append(svg("feFlood", {"flood-color":"#808080",result:"neutral"}), map,
        svg("feComposite",{in2:"neutral",operator:"over",result:"field"}), displacement, light, transfer, composite);
    root.append(filter);
    document.body.append(root);
    const pointer = document.createElement("span");
    pointer.style.cssText = "position:fixed;top:0;left:0;width:8px;height:8px;border-radius:50%;background:#ff982d;box-shadow:0 0 0 2px #221a14;pointer-events:none;z-index:9998";
    pointer.hidden = true;
    document.body.append(pointer);
    let target, localX, localY, diameter, previousFilter, amount = 0;
    function reset() {
        if (target) target.style.filter = previousFilter;
        target = null;
        amount = 0;
        pointer.hidden = true;
    }
    function grab(x,y) {
        const hit = document.elementFromPoint(x,y);
        const surface = hit?.closest("article,header,footer,section,main > *") || hit?.closest("main");
        if (!surface) return false;
        if (target !== surface) {
            reset();
            target = surface;
            previousFilter = surface.style.filter;
            surface.style.filter = "url(#relevo-pinca)";
        }
        const rect = surface.getBoundingClientRect();
        localX = x - rect.left;
        localY = y - rect.top;
        diameter = Math.min(360, innerWidth * .68);
        for (const layer of [map,light]) {
            layer.setAttribute("x",localX - diameter/2);
            layer.setAttribute("y",localY - diameter/2);
            layer.setAttribute("width",diameter);
            layer.setAttribute("height",diameter);
        }
        return true;
    }
    return {
        grab, reset,
        aim(x,y) {
            pointer.hidden = !Number.isFinite(x);
            if (!pointer.hidden) pointer.style.transform = "translate(" + (x-4) + "px," + (y-4) + "px)";
        },
        draw(goal) {
            if (!target) return false;
            amount += (goal - amount) * .23;
            if (!goal && amount < .015) { reset(); return false; }
            displacement.setAttribute("scale", (diameter * .76 * amount).toFixed(2));
            opacity.setAttribute("slope", amount.toFixed(3));
            return true;
        }
    };
}
