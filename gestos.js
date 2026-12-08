import { FilesetResolver, HandLandmarker } from "./camera/vision_bundle.mjs";

import { createRelief } from "./relevo.js";
import { holdProject, selectProject, turnProject } from "./projetos-orbita.js?v=3";

let relief;
let finger, touchFrame = 0, touchStrength = 0;
const guiaPinca = document.querySelector(".guia-pinca");
let pinchScrollStart;
window.addEventListener("scroll", () => {
    if (pinchScrollStart !== undefined && window.scrollY !== pinchScrollStart && guiaPinca) {
        guiaPinca.hidden = true;
    }
}, { passive:true });
function scrollDrag(anchor, y, gain = 1) {
    const delta = anchor.lastY - y;
    if (Math.abs(delta) < 2) return;
    const before = window.scrollY;
    pinchScrollStart = before;
    window.scrollBy({top:delta * gain, behavior:"instant"});
    if (window.scrollY !== before && guiaPinca) guiaPinca.hidden = true;
    anchor.lastY = y;
}
function midpoint(touches) {
    const [a,b] = touches;
    return { x:(a.clientX+b.clientX)/2, y:(a.clientY+b.clientY)/2 };
}
function animateTouch() {
    if (finger && touchStrength) relief.grab(finger.x, finger.y);
    if (relief.draw(touchStrength) || (finger && touchStrength)) touchFrame = requestAnimationFrame(animateTouch);
    else touchFrame = 0;
}
function releaseTouch() {
    finger = undefined;
    touchStrength = 0;
    pinchScrollStart = undefined;
}
window.addEventListener("touchstart", event => {
    releaseTouch();
    if (event.touches.length === 2) {
        const {x,y} = midpoint(event.touches);
        if (event.target.closest?.("aside,input,textarea,select")) return;
        relief ??= createRelief();
        relief.grab(x,y);
        if (event.cancelable) event.preventDefault();
        finger = { pair:true, x, y, lastY:y };
        pinchScrollStart = window.scrollY;
        touchStrength = .55;
        if (!touchFrame) touchFrame = requestAnimationFrame(animateTouch);
        return;
    }
    if (event.touches.length !== 1) return;
    const { clientX:x, clientY:y } = event.touches[0];
    finger = { startX:x, startY:y, x, y };
}, { passive:false });
window.addEventListener("touchmove", event => {
    if (finger?.pair && event.touches.length === 2) {
        if (!event.cancelable) return;
        event.preventDefault();
        Object.assign(finger, midpoint(event.touches));
        scrollDrag(finger, finger.y);
        return;
    }
    if (!finger || event.touches.length !== 1) return;
    const { clientX:x, clientY:y } = event.touches[0];
    const moved = Math.hypot(x - finger.startX, y - finger.startY);
    if (moved < 7 && !touchStrength) return;
    relief ??= createRelief();
    relief.aim();
    Object.assign(finger, { x, y });
    touchStrength = Math.min(1, .25 + moved / 130);
    if (!touchFrame) touchFrame = requestAnimationFrame(animateTouch);
}, { passive:false });
window.addEventListener("touchend", releaseTouch, { passive:true });
window.addEventListener("touchcancel", releaseTouch, { passive:true });
window.addEventListener("pagehide", () => {
    cancelAnimationFrame(touchFrame);
    touchFrame = 0;
    releaseTouch();
});
const assets = new URL("./camera/", import.meta.url);
const video = document.createElement("video");
video.muted = true;
video.playsInline = true;
let stream, reader, frame, session = 0;
const diagnostico = new URLSearchParams(location.search).has("diagnostico");
const estado = document.createElement("output");
if (diagnostico) {
    const painel = document.createElement("aside");
    painel.style.cssText = "position:fixed;bottom:12px;right:12px;z-index:9999;width:min(250px,85vw);padding:10px;background:#171717;color:white;border:1px solid #f90;border-radius:8px;font:14px/1.4 system-ui";
    video.style.cssText = "display:block;width:100%;max-height:150px;object-fit:contain;background:#111";
    painel.append(video, estado);
    document.body.append(painel);
}
function informar(texto) {
    if (diagnostico && estado.textContent !== texto) estado.textContent = texto;
}

function stop() {
    if (!touchFrame) relief?.reset();
    session++;
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
    video.srcObject = null;
    reader?.close();
    reader = undefined;
}

function trackHand(detector) {
    relief ??= createRelief();
    let strength = 0;
    let anchor, previousTime = -1, lastSeen = -Infinity;
    function update(now) {
        if (finger || touchFrame) {
            anchor = undefined;
            strength = 0;
            frame = requestAnimationFrame(tick);
            return;
        }
        if (video.readyState >= 2 && previousTime !== video.currentTime) {
            previousTime = video.currentTime;
            const result = detector.detectForVideo(video, now);
            const hand = result.landmarks[0];
            const points = result.worldLandmarks[0];
            if (hand) {
                if (now - lastSeen > 220) anchor = undefined;
                lastSeen = now;
                const projected = (a,b) => Math.hypot((hand[a].x-hand[b].x)*video.videoWidth,
                    (hand[a].y-hand[b].y)*video.videoHeight);
                const x = (1 - (hand[4].x + hand[8].x) / 2) * (innerWidth - 1);
                const y = (hand[4].y + hand[8].y) / 2 * (innerHeight - 1);
                const palmWidth = Math.max(1, projected(5,17), projected(0,9)*.8);
                let pinch = projected(4,8) / palmWidth;
                if (points) {
                    const distance = (a,b) => Math.hypot(points[a].x-points[b].x,
                        points[a].y-points[b].y,points[a].z-points[b].z);
                    const spatial = distance(4,8) / Math.max(.001,distance(5,17));
                    pinch = Math.min(spatial, .7 * pinch + .3 * spatial);
                }
                if (pinch < (anchor ? .66 : .43)) {
                    const tipX = (1 - hand[8].x) * (innerWidth - 1);
                    const tipY = hand[8].y * (innerHeight - 1);
                    if (!anchor) {
                        const card = selectProject(tipX, tipY);
                        anchor = { palmWidth, lastY:card ? tipY : y, filteredY:y, card };
                        if (card) {
                            holdProject(card);
                            if (guiaPinca) guiaPinca.hidden = true;
                        }
                    }
                    if (anchor.card && !anchor.card.hidden) {
                        const delta = anchor.lastY - tipY;
                        if (Math.abs(delta) >= 55) {
                            turnProject(delta);
                            anchor.lastY = tipY;
                        }
                        relief.reset();
                        relief.aim(tipX, tipY);
                        strength = 0;
                        informar("Projeto selecionado. Puxe para cima ou para baixo para trocar.");
                    } else {
                        relief.aim();
                        anchor.filteredY += (y - anchor.filteredY) * .65;
                        scrollDrag(anchor, anchor.filteredY, 2.8);
                        relief.grab(x,y);
                        strength = Math.min(1, Math.max(.23, .36 + 2.4*(palmWidth/anchor.palmWidth - 1)));
                        informar("Pinça ativa. Mova para cima ou para baixo para rolar.");
                    }
                } else {
                    anchor = undefined;
                    pinchScrollStart = undefined;
                    strength = 0;
                    relief.aim(x,y);
                    informar("Mire com os dedos e faça uma pinça para ampliar.");
                }
            }
        }
        if (now - lastSeen > 220) {
            anchor = undefined;
            pinchScrollStart = undefined;
            strength = 0;
            relief.aim();
            informar("Nenhuma mão detectada. Confira a imagem acima.");
        }
        relief.draw(strength);
        frame = requestAnimationFrame(tick);
    }
    function tick(now) {
        try { update(now); }
        catch (error) { stop(); informar("Leitura interrompida. Recarregue para tentar novamente."); console.warn("Leitura da mão interrompida.", error); }
    }
    frame = requestAnimationFrame(tick);
}

async function start() {
    const id = ++session;
    if (!navigator.mediaDevices?.getUserMedia) { informar("A câmera exige localhost ou HTTPS."); return; }
    informar("Aguardando a câmera e a permissão do navegador.");
    try {
        const camera = await navigator.mediaDevices.getUserMedia({
            audio: false, video: { facingMode: { ideal: "user" }, width: { ideal: 640 } }
        });
        if (id !== session) { camera.getTracks().forEach(track => track.stop()); return; }
        stream = camera;
        stream.getVideoTracks()[0].addEventListener("ended", () => {
            if (id === session) { stop(); informar("Câmera desconectada. Recarregue após reconectar."); }
        });
        informar("Aguardando imagem da câmera.");
        video.srcObject = stream;
        await video.play();
        if (id !== session) return;
        informar("Preparando o reconhecimento da mão.");
        const files = await FilesetResolver.forVisionTasks(new URL("wasm", assets).href);
        if (id !== session) return;
        const detector = await HandLandmarker.createFromOptions(files, {
            baseOptions: { modelAssetPath: new URL("hand_landmarker.task", assets).href },
            runningMode: "VIDEO", numHands: 1
        });
        if (id !== session) { detector.close(); return; }
        reader = detector;
        trackHand(reader);
    } catch (error) {
        if (id === session) {
            stop();
            informar(error.name === "NotAllowedError" ? "Acesso à câmera negado no navegador." :
                "Falha ao iniciar a câmera ou o reconhecimento (" + error.name + ").");
            console.warn("Navegação por gestos indisponível.", error);
        }
    }
}

window.addEventListener("pagehide", stop);
window.addEventListener("pageshow", event => { if (event.persisted) start(); });
start();
