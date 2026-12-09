const anoAtual = document.querySelector("#ano-atual");

anoAtual.textContent = new Date().getFullYear();

const botaoTema = document.querySelector("#alternar-tema");
const rotuloTema = botaoTema.querySelector(".rotulo-tema");
const iconeTema = botaoTema.querySelector(".icone-tema");

function aplicarTema(tema)
{
    const claro = tema === "claro";
    document.body.classList.toggle("tema-claro", claro);
    rotuloTema.textContent = claro ? "Tema claro" : "Tema escuro";
    iconeTema.textContent = claro ? "☼" : "☾";
    botaoTema.setAttribute("aria-pressed", claro);
}

aplicarTema(localStorage.getItem("tema") ?? "claro");

botaoTema.addEventListener("click", function ()
{
    const tema = document.body.classList.contains("tema-claro") ? "escuro" : "claro";
    aplicarTema(tema);
    localStorage.setItem("tema", tema);
});

const linksNavegacao = document.querySelectorAll('.cabecalho nav a[href^="#"]');

function atualizarLinkAtivo()
{
    const alvo = location.hash || "#inicio";
    linksNavegacao.forEach(link => {
        if (link.hash === alvo) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
    });
}

window.addEventListener("hashchange", atualizarLinkAtivo);
atualizarLinkAtivo();

const videoProjetos = document.querySelector(".tunel-projetos");
const movimentoReduzido = window.matchMedia("(prefers-reduced-motion: reduce)");

function atualizarAnimacaoProjetos()
{
    if (movimentoReduzido.matches)
    {
        videoProjetos.pause();
        videoProjetos.removeAttribute("src");
        videoProjetos.load();
        return;
    }

    videoProjetos.src = videoProjetos.dataset.src;
    videoProjetos.play().catch(() => {
        // O pôster continua visível quando o navegador bloqueia a reprodução automática.
    });
}

movimentoReduzido.addEventListener("change", atualizarAnimacaoProjetos);
atualizarAnimacaoProjetos();

const cenaProjetos = document.querySelector("#projetos");
const orbitaProjetos = cenaProjetos.querySelector(".orbita-projetos");
const cartoesProjetos = Array.from(orbitaProjetos.querySelectorAll(".cartao-orbita"));
const abrirProjeto = cenaProjetos.querySelector(".abrir-projeto");
const posicoesProjetos = ["principal", "proximo", "distante", "anterior"];
let projetoAtual = 0;
let esperaContato;
let inicioArraste = null;
let suprimirCliqueAte = 0;

function atualizarLinkDoProjeto()
{
    const { link, linkLocal, titulo } = cartoesProjetos[projetoAtual].dataset;
    const base = location.protocol === "file:"
        ? document.querySelector('link[rel="canonical"]').href
        : document.baseURI;

    abrirProjeto.href = new URL(location.protocol === "file:" && linkLocal ? linkLocal : link, base);
    abrirProjeto.setAttribute("aria-label", "Abrir " + titulo);
    abrirProjeto.title = "Abrir " + titulo;
}

atualizarLinkDoProjeto();

function selecionarProjeto(indice)
{
    const total = cartoesProjetos.length;
    const proximoProjeto = (indice + total) % total;
    if (proximoProjeto === projetoAtual) return;

    projetoAtual = proximoProjeto;
    clearTimeout(esperaContato);
    if (!movimentoReduzido.matches)
    {
        cenaProjetos.setAttribute("data-trocando", "");
        esperaContato = setTimeout(() => cenaProjetos.removeAttribute("data-trocando"), 650);
    }

    cartoesProjetos.forEach((cartao, i) => {
        const posicao = (i - projetoAtual + total) % total;
        cartao.dataset.posicao = posicoesProjetos[posicao];
        cartao.setAttribute("aria-pressed", String(posicao === 0));
    });

    atualizarLinkDoProjeto();
    cenaProjetos.style.setProperty("--giro-cena", [0, 8, 3, -8][projetoAtual] + "deg");
}

cartoesProjetos.forEach((cartao, i) => {
    cartao.addEventListener("click", evento => {
        if (evento.detail && performance.now() < suprimirCliqueAte) return;
        selecionarProjeto(i);
    });
});

orbitaProjetos.addEventListener("keydown", evento => {
    if (evento.key !== "ArrowRight" && evento.key !== "ArrowLeft") return;
    evento.preventDefault();
    selecionarProjeto(projetoAtual + (evento.key === "ArrowRight" ? 1 : -1));
    cartoesProjetos[projetoAtual].focus({ preventScroll: true });
});

let impulsoRoda = 0;
let ultimoEventoRoda = -Infinity;
let ultimaTrocaRoda = -Infinity;

window.addEventListener("wheel", evento => {
    if (evento.ctrlKey || evento.metaKey) return;

    const delta = Math.abs(evento.deltaY) >= Math.abs(evento.deltaX) ? evento.deltaY : evento.deltaX;
    if (!delta) return;

    const agora = performance.now();
    if (agora - ultimoEventoRoda > 160 || Math.sign(delta) !== Math.sign(impulsoRoda))
    {
        impulsoRoda = 0;
    }
    ultimoEventoRoda = agora;

    const unidade = [1, 16, window.innerHeight][evento.deltaMode] ?? 1;
    impulsoRoda += delta * unidade;
    if (Math.abs(impulsoRoda) < 22) return;

    const direcao = Math.sign(impulsoRoda);
    impulsoRoda = 0;
    if (agora - ultimaTrocaRoda < 420) return;

    ultimaTrocaRoda = agora;
    selecionarProjeto(projetoAtual + direcao);
}, { passive: true });

cenaProjetos.addEventListener("pointerdown", evento => {
    if (!evento.isPrimary || evento.button !== 0 || evento.target.closest("a")) return;
    inicioArraste = { id: evento.pointerId, x: evento.clientX, y: evento.clientY };
});

cenaProjetos.addEventListener("pointermove", evento => {
    if (inicioArraste?.id !== evento.pointerId) return;
    const deslocamento = evento.clientX - inicioArraste.x;
    if (Math.abs(deslocamento) < 10 || Math.abs(deslocamento) < Math.abs(evento.clientY - inicioArraste.y)) return;
    if (!cenaProjetos.hasPointerCapture(evento.pointerId)) cenaProjetos.setPointerCapture(evento.pointerId);
    if (!movimentoReduzido.matches)
    {
        const arraste = Math.max(-62, Math.min(62, deslocamento * .44));
        cenaProjetos.style.setProperty("--arraste-cena", arraste + "px");
    }
});

function terminarArraste(evento)
{
    if (inicioArraste?.id !== evento.pointerId) return;
    const dx = evento.clientX - inicioArraste.x;
    const dy = evento.clientY - inicioArraste.y;
    inicioArraste = null;
    cenaProjetos.style.removeProperty("--arraste-cena");

    if (evento.type === "pointercancel" || Math.abs(dx) < 36 || Math.abs(dx) <= Math.abs(dy)) return;
    suprimirCliqueAte = performance.now() + 400;
    selecionarProjeto(projetoAtual - Math.sign(dx));
}

window.addEventListener("pointerup", terminarArraste);
window.addEventListener("pointercancel", terminarArraste);

const previaCamera = document.querySelector("#previa-camera");
const estadoCamera = document.querySelector("#estado-camera");
let sessaoCamera;
let cameraLiberada = false;

function desligarCamera(mensagem = "")
{
    sessaoCamera?.abort();
    sessaoCamera = undefined;
    previaCamera.srcObject?.getTracks().forEach(trilha => trilha.stop());
    previaCamera.srcObject = null;
    previaCamera.hidden = true;
    estadoCamera.textContent = mensagem;
}

function iniciarCameraNoToque()
{
    window.addEventListener("touchend", () => ligarCamera(true), { once: true, passive: true });
}

async function ligarCamera(aposToque = false)
{
    if (sessaoCamera || document.hidden) return;
    if (location.protocol === "file:" || !navigator.mediaDevices?.getUserMedia)
    {
        estadoCamera.textContent = "Gestos por câmera disponíveis em HTTPS.";
        return;
    }

    const sessao = new AbortController();
    const iniciouComInteracao = aposToque || Boolean(navigator.userActivation?.hasBeenActive);
    sessaoCamera = sessao;

    try
    {
        const camera = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: "user" }, width: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }
        });
        if (sessao.signal.aborted || document.hidden)
        {
            camera.getTracks().forEach(trilha => trilha.stop());
            if (!sessao.signal.aborted) desligarCamera();
            return;
        }

        cameraLiberada = true;
        previaCamera.srcObject = camera;
        previaCamera.hidden = false;
        camera.getVideoTracks()[0].addEventListener("ended", () => {
            if (!sessao.signal.aborted) desligarCamera("A câmera foi desconectada.");
        });

        await previaCamera.play();
        if (sessao.signal.aborted) return;

        const { rastrearGestos } = await import("./gestos.js?v=10");
        if (sessao.signal.aborted) return;
        await rastrearGestos(previaCamera, sessao.signal,
            direcao => selecionarProjeto(projetoAtual - direcao),
            () => location.assign(abrirProjeto.href),
            () => desligarCamera("Reconhecimento da mão indisponível."));

        if (!sessao.signal.aborted) estadoCamera.textContent = "Deslize quatro dedos para o lado. Dobre e estenda o indicador para abrir.";
    }
    catch (erro)
    {
        if (sessao.signal.aborted) return;
        if (erro.name !== "NotAllowedError")
        {
            desligarCamera("Gestos por câmera indisponíveis.");
            return;
        }

        const permissao = await navigator.permissions?.query({ name: "camera" }).catch(() => null);
        if (sessao.signal.aborted) return;
        if (!iniciouComInteracao && permissao?.state !== "denied")
        {
            desligarCamera();
            iniciarCameraNoToque();
        }
        else
        {
            cameraLiberada = false;
            desligarCamera("Permita a câmera no navegador para usar os gestos.");
        }
    }
}

if (window.matchMedia("(any-pointer: coarse)").matches || navigator.maxTouchPoints > 0)
{
    ligarCamera();
    window.addEventListener("pagehide", () => desligarCamera());
    window.addEventListener("pageshow", evento => {
        if (evento.persisted && cameraLiberada) ligarCamera();
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden && previaCamera.srcObject) desligarCamera();
        else if (!document.hidden && cameraLiberada) ligarCamera();
    });
}
