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

const linksNavegacao = document.querySelectorAll('nav a[href^="#"]');
const secoesNavegacao = document.querySelectorAll("main section[id]");
const cabecalho = document.querySelector(".cabecalho");

function atualizarLinkAtivo()
{
    let idSecaoAtual = "inicio";

    const margemRolagem = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
    const limiteVisivel = window.scrollY + Math.max(cabecalho.offsetHeight, margemRolagem) + 2;
    const fimDaPagina = document.documentElement.scrollHeight - window.innerHeight;

    secoesNavegacao.forEach(function (secao)
    {
        if (limiteVisivel >= secao.offsetTop)
        {
            idSecaoAtual = secao.id;
        }
    });

    if (window.scrollY >= fimDaPagina - 2)
    {
        const ancora = Array.from(secoesNavegacao).find(secao => "#" + secao.id === location.hash);
        const ancoraVisivel = ancora && ancora.getBoundingClientRect().top < window.innerHeight;
        if (ancoraVisivel)
        {
            idSecaoAtual = ancora.id;
        }
        else if (fimDaPagina > 0)
        {
            idSecaoAtual = secoesNavegacao[secoesNavegacao.length - 1].id;
        }
    }

    linksNavegacao.forEach(function (link)
    {
        const linkRepresentaSecao =
            link.getAttribute("href") === "#" + idSecaoAtual;

        if (linkRepresentaSecao === true)
        {
            link.setAttribute("aria-current", "location");
        }
        else
        {
            link.removeAttribute("aria-current");
        }
    });
}

window.addEventListener("scroll", atualizarLinkAtivo);
window.addEventListener("resize", atualizarLinkAtivo);
window.addEventListener("hashchange", atualizarLinkAtivo);

atualizarLinkAtivo();

const botaoVoltarTopo = document.querySelector("#voltar-topo");

function atualizarBotaoVoltarTopo()
{
    botaoVoltarTopo.hidden = window.scrollY < 400;
}

window.addEventListener("scroll", atualizarBotaoVoltarTopo);

atualizarBotaoVoltarTopo();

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
const posicoesProjetos = ["principal", "proximo", "anterior"];
let projetoAtual = 0;
let esperaContato;
let inicioArraste = null;
let suprimirCliqueAte = 0;
let ultimaTrocaPorRoda = -Infinity;
let inicioToque = null;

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

    const atual = cartoesProjetos[projetoAtual];
    abrirProjeto.href = atual.dataset.link;
    abrirProjeto.setAttribute("aria-label", "Abrir " + atual.dataset.titulo);
    cenaProjetos.style.setProperty("--giro-cena", [0, 8, -8][projetoAtual] + "deg");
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

cenaProjetos.addEventListener("wheel", evento => {
    if (evento.ctrlKey || evento.metaKey) return;
    const delta = Math.abs(evento.deltaX) > Math.abs(evento.deltaY) ? evento.deltaX : evento.deltaY;
    const agora = performance.now();
    if (Math.abs(delta) < 4 || agora - ultimaTrocaPorRoda < 420) return;
    ultimaTrocaPorRoda = agora;
    selecionarProjeto(projetoAtual + Math.sign(delta));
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

cenaProjetos.addEventListener("touchstart", evento => {
    const toque = evento.touches[0];
    inicioToque = evento.touches.length === 1 ? { x: toque.clientX, y: toque.clientY } : null;
}, { passive: true });

cenaProjetos.addEventListener("touchend", evento => {
    if (!inicioToque || evento.touches.length) return;
    const toque = evento.changedTouches[0];
    const dx = toque.clientX - inicioToque.x;
    const dy = toque.clientY - inicioToque.y;
    inicioToque = null;
    if (Math.abs(dy) > 46 && Math.abs(dy) > Math.abs(dx))
    {
        selecionarProjeto(projetoAtual - Math.sign(dy));
    }
}, { passive: true });

cenaProjetos.addEventListener("touchcancel", () => { inicioToque = null; });
