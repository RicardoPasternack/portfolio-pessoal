import {FilesetResolver, HandLandmarker} from "@mediapipe/tasks-vision";
import {Vector3} from "three";
import {criarEstabilizador} from "./estabilizar.js";

function dobra(a,b,c) {
    const u = [b.x-a.x,b.y-a.y,b.z-a.z], v = [c.x-b.x,c.y-b.y,c.z-b.z];
    const cos = (u[0]*v[0]+u[1]*v[1]+u[2]*v[2]) / Math.max(1e-8,Math.hypot(...u)*Math.hypot(...v));
    return Math.acos(Math.max(-1,Math.min(1,cos))) * 180 / Math.PI;
}

export function medirPose(pontos) {
    const p = pontos.map(({x,y,z}) => new Vector3(x,y,z));
    const largura = p[5].distanceTo(p[17]);
    const normal = p[5].clone().sub(p[0]).cross(p[17].clone().sub(p[0]));
    if (largura < 1e-5 || normal.length() < largura**2*.16) return null;
    normal.normalize();
    const limitar = (v,max) => Math.max(0,Math.min(max,v));
    const abertura = p[2].distanceTo(p[5]) / largura;
    const polegar = [limitar((1.02-abertura)*62,34),
        limitar(dobra(p[1],p[2],p[3])-8,32), limitar(dobra(p[2],p[3],p[4])-5,48)];
    return [polegar,...[5,9,13,17].map(i => {
        const comprimento = [0,1,2].reduce((s,j) => s+p[i+j].distanceTo(p[i+j+1]),0);
        const alcance = p[i].distanceTo(p[i+3])/Math.max(.0001,comprimento);
        // A distância entre base e ponta indica recolhimento em ambas as mãos,
        // mesmo quando a profundidade estimada troca o sinal de uma articulação.
        const recolhido = limitar((.96-alcance)/.52,1);
        const proximal = p[i+1].clone().sub(p[i]).normalize();
        const inclinacao = Math.asin(Math.min(1,Math.abs(proximal.dot(normal))))*180/Math.PI;
        return [limitar(Math.max(inclinacao-7,48*recolhido),62),
            limitar(Math.max(dobra(p[i],p[i+1],p[i+2])-7,58*recolhido),86),
            limitar(Math.max(dobra(p[i+1],p[i+2],p[i+3])-7,32*recolhido),62)];
    })];
}

export function prepararCamera(atualizar, restaurar) {
    const botao = document.querySelector("#camera"), fontes = document.querySelector("#fontes");
    const video = document.querySelector("#previa"), estado = document.querySelector("#captura");
    const manual = document.querySelector("#dedos");
    let detector, fluxo, quadro, sessao = 0, ativo = false;
    async function listar() {
        const escolha = fontes.value;
        const dispositivos = await navigator.mediaDevices.enumerateDevices();
        fontes.replaceChildren(new Option("Padrão do sistema",""));
        for (const d of dispositivos.filter(d => d.kind === "videoinput" && d.deviceId))
            fontes.add(new Option(d.label || "Câmera " + fontes.length,d.deviceId));
        if (Array.from(fontes.options).some(o => o.value === escolha)) fontes.value = escolha;
    }
    function parar(mensagem) {
        if (ativo) restaurar();
        sessao++;
        ativo = false;
        cancelAnimationFrame(quadro);
        fluxo?.getTracks().forEach(t => t.stop());
        fluxo = null;
        video.srcObject = null;
        video.hidden = true;
        manual.disabled = false;
        botao.textContent = "Usar câmera";
        estado.textContent = mensagem;
    }
    async function ligar() {
        parar("");
        const id = sessao;
        ativo = true;
        botao.textContent = "Parar câmera";
        estado.textContent = "Abrindo a câmera…";
        try {
            const escolhido = fontes.value;
            const stream = await navigator.mediaDevices.getUserMedia({audio:false, video:{
                width:{ideal:1280}, height:{ideal:720}, deviceId: escolhido ? {exact:escolhido} : undefined
            }});
            if (id !== sessao) {stream.getTracks().forEach(t => t.stop()); return;}
            fluxo = stream;
            const trilha = stream.getVideoTracks()[0];
            trilha.onended = () => {if (id === sessao) parar("Câmera desconectada.");};
            video.srcObject = stream;
            video.hidden = false;
            await video.play();
            if (id !== sessao) return;
            await listar();
            if (id !== sessao) return;
            fontes.value = trilha.getSettings().deviceId || "";
            estado.textContent = "Carregando rastreamento…";
            detector ??= FilesetResolver.forVisionTasks(new URL("wasm", document.baseURI).href)
                .then(arquivos => {
                    const nomeWasm = new URL(arquivos.wasmBinaryPath).pathname.split("/").at(-1);
                    const recursos = { ...arquivos, wasmBinaryPath: new URL("../camera/wasm/" + nomeWasm, document.baseURI).href };
                    const modelo = new URL("../camera/hand_landmarker.task", document.baseURI).href;
                    return Promise.all([0,1].map(() => HandLandmarker.createFromOptions(recursos, {
                        baseOptions:{modelAssetPath:modelo}, runningMode:"VIDEO", numHands:2
                    })));
                }).catch(erro => {detector = null; throw erro;});
            const [rastreador,refletido] = await detector;
            const espelho = document.createElement("canvas");
            espelho.width = video.videoWidth;
            espelho.height = video.videoHeight;
            const pincel = espelho.getContext("2d");
            pincel.setTransform(-1,0,0,1,espelho.width,0);
            if (id !== sessao) return;
            manual.disabled = true;
            let anterior = -1, instante = -100;
            const rastros = new Map(["Left","Right"].map(lado => [lado,{
                estabilizar:criarEstabilizador(), ultima:-Infinity, punho:null, quadro:null, confirmacoes:0
            }]));
            function ler(agora) {
                if (id !== sessao) return;
                if (video.readyState >= 2 && video.currentTime !== anterior && agora-instante >= 30) {
                    anterior = video.currentTime;
                    instante = agora;
                    try {
                        const resultado = rastreador.detectForVideo(video, agora);
                        pincel.drawImage(video,0,0,espelho.width,espelho.height);
                        const segunda = refletido.detectForVideo(espelho,agora);
                        // Associa somente punhos coincidentes e de lateralidade complementar.
                        for (const [i,imagem] of resultado.landmarks.entries()) {
                            const j = segunda.landmarks.findIndex((outra,k) =>
                                segunda.handedness[k][0].categoryName !== resultado.handedness[i][0].categoryName &&
                                Math.hypot(1-outra[0].x-imagem[0].x,outra[0].y-imagem[0].y)<.055);
                            if (j < 0) continue;
                            const outra = segunda.worldLandmarks[j];
                            resultado.worldLandmarks[i] = resultado.worldLandmarks[i].map((p,k) => ({
                                x:(p.x-outra[k].x)/2,y:(p.y+outra[k].y)/2,z:(p.z+outra[k].z)/2
                            }));
                        }
                        const poses = new Map();
                        const deteccoes = [];
                        for (const [i,mao] of resultado.worldLandmarks.entries()) {
                            const classe = resultado.handedness[i]?.[0];
                            if (!classe || !rastros.has(classe.categoryName)) continue;
                            deteccoes.push({mao,classe,i,punho:resultado.landmarks[i][0]});
                        }
                        const custo = (lado,d) => {
                            const r = rastros.get(lado);
                            const distancia = agora-r.ultima < 400 && r.punho ?
                                Math.hypot(r.punho.x-d.punho.x,r.punho.y-d.punho.y) : .12;
                            return distancia+(lado === d.classe.categoryName ? 0 : .09*d.classe.score);
                        };
                        if (deteccoes.length === 2) {
                            const [a,b] = deteccoes;
                            const ordem = custo("Left",a)+custo("Right",b) <= custo("Left",b)+custo("Right",a);
                            poses.set("Left",ordem ? a : b);
                            poses.set("Right",ordem ? b : a);
                        } else if (deteccoes.length === 1) {
                            const [d] = deteccoes;
                            poses.set(custo("Left",d)<custo("Right",d) ? "Left" : "Right",d);
                        }
                        const quadros = new Map();
                        for (const [lado,{mao,classe,i}] of poses) {
                            const rastro = rastros.get(lado);
                            const leitura = rastro.estabilizar(mao,classe,agora,
                                resultado.landmarks[i],video.videoWidth/video.videoHeight);
                            const pose = leitura && medirPose(leitura.pontos);
                            if (!pose) continue;
                            if (agora-rastro.ultima > 620) rastro.quadro = null;
                            rastro.confirmacoes = agora-rastro.ultima < 180 ? rastro.confirmacoes+1 : 1;
                            if (rastro.quadro || rastro.confirmacoes >= 2) {
                                rastro.quadro = {pose,pontos:leitura.pontos,dt:Math.min(.12,(agora-rastro.ultima)/1000)};
                            }
                            rastro.punho = resultado.landmarks[i][0];
                            rastro.ultima = agora;
                        }
                        for (const [lado,rastro] of rastros) {
                            if (rastro.quadro && agora-rastro.ultima < 620) quadros.set(lado,rastro.quadro);
                        }
                        atualizar(quadros);
                        const texto = quadros.size === 2 ? "Acompanhando as duas mãos." :
                            quadros.size === 1 ? "Acompanhando sua mão." : "Mostre uma ou duas mãos à câmera.";
                        if (estado.textContent !== texto) estado.textContent = texto;
                    } catch (erro) {console.error(erro); parar("Falha no rastreamento. Tente novamente."); return;}
                }
                quadro = requestAnimationFrame(ler);
            }
            quadro = requestAnimationFrame(ler);
        } catch (erro) {
            if (id !== sessao) return;
            const mensagens = {NotFoundError:"Nenhuma câmera disponível. Confira o modo USB do telefone.",
                NotAllowedError:"Permita o uso da câmera nas configurações deste site.",
                NotReadableError:"Câmera indisponível. Feche outros aplicativos que estejam usando a câmera."};
            console.error(erro);
            parar(mensagens[erro.name] || "Falha ao iniciar a câmera ou carregar o rastreamento.");
        }
    }
    botao.disabled = false;
    if (location.protocol === "file:") {
        botao.onclick = () => location.assign("http://127.0.0.1:8746/");
        return;
    }
    if (!navigator.mediaDevices) {botao.disabled = true; estado.textContent = "Abra o visor em localhost para usar a câmera."; return;}
    listar().catch(() => {});
    navigator.mediaDevices.addEventListener("devicechange", () => listar().catch(() => {}));
    botao.onclick = () => ativo ? parar("Controle manual ativo.") : ligar();
    fontes.onchange = () => {if (ativo) ligar();};
    window.addEventListener("pagehide", () => parar(""));
}
