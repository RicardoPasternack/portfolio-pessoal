import { FilesetResolver, HandLandmarker } from "./camera/vision_bundle.mjs";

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
    session++;
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
    video.srcObject = null;
    reader?.close();
    reader = undefined;
}

function trackHand(detector) {
    let anchor, previousTime = -1, lastSeen = -Infinity;
    function update(now) {
        if (video.readyState >= 2 && previousTime !== video.currentTime) {
            previousTime = video.currentTime;
            const result = detector.detectForVideo(video, now);
            const hand = result.landmarks[0];
            const points = result.worldLandmarks[0];
            if (now - lastSeen > 180) anchor = undefined;
            if (!hand && !anchor) informar("Nenhuma mão detectada. Confira a imagem acima.");
            if (hand && points) {
                const side = result.handedness[0]?.[0]?.categoryName;
                if (anchor && anchor.side !== side) anchor = undefined;
                lastSeen = now;
                const distance = (a, b) => Math.hypot(points[a].x - points[b].x,
                    points[a].y - points[b].y, points[a].z - points[b].z);
                const pinch = distance(4, 8) / Math.max(0.001, distance(5, 17));
                const curled = [8, 12, 16, 20].filter(tip =>
                    distance(tip, 0) < distance(tip - 2, 0) * 1.08).length;
                const holding = pinch < (anchor ? 0.65 : 0.45) || curled >= (anchor ? 2 : 3);
                informar(holding ? "Arraste ativo. Abra a mão para soltar." : "Mão detectada. Faça uma pinça e mova a mão.");
                const y = (hand[0].y + hand[5].y + hand[17].y) / 3;
                if (!holding) anchor = undefined;
                else if (!anchor) anchor = { y, top: window.scrollY, side };
                else {
                    const top = anchor.top + (anchor.y - y) * window.innerHeight * 2.3;
                    if (Math.abs(top - window.scrollY) > 5) window.scrollTo({ top, behavior: "instant" });
                }
            }
        }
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
