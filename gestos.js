const PONTOS_PALMA = [0, 5, 9, 13, 17];
const PONTAS_DESLIZE = [8, 12, 16, 20];

function extensaoDoDedo(pontos, base)
{
    const distancia = (a, b) => Math.hypot(
        pontos[a].x - pontos[b].x,
        pontos[a].y - pontos[b].y,
        (pontos[a].z ?? 0) - (pontos[b].z ?? 0)
    );
    const comprimento = distancia(base, base + 1) + distancia(base + 1, base + 2)
        + distancia(base + 2, base + 3);

    return comprimento > 0 ? distancia(base, base + 3) / comprimento : 0;
}

export function criarLeitorDeGestos(aoDeslizar, aoTocar)
{
    let amostras = [];
    let toque;
    let retorno;
    let bloquearAte = -Infinity;

    return (mao, agora, pontosEspaciais = mao, reiniciarMao = false) => {
        if (!mao)
        {
            amostras = [];
            toque = undefined;
            if (retorno)
            {
                retorno.semMaoDesde ??= agora;
                retorno.estavel = undefined;
            }
            return;
        }
        if (agora < bloquearAte) return;

        const x = 1 - PONTOS_PALMA.reduce((soma, i) => soma + mao[i].x, 0) / PONTOS_PALMA.length;
        const y = PONTOS_PALMA.reduce((soma, i) => soma + mao[i].y, 0) / PONTOS_PALMA.length;

        // Compara as quatro pontas no vídeo espelhado e deixa o polegar fora do gesto.
        const pontas = PONTAS_DESLIZE.map(i => ({ x: 1 - mao[i].x, y: mao[i].y }));
        if (retorno)
        {
            if (reiniciarMao || (retorno.semMaoDesde !== undefined && agora - retorno.semMaoDesde >= 500))
            {
                retorno = { pontas, tolerancia: retorno.tolerancia };
            }
            retorno.semMaoDesde = undefined;

            const naOrigem = pontas.every((ponta, i) =>
                Math.abs(ponta.x - retorno.pontas[i].x) <= retorno.tolerancia
                && Math.abs(ponta.y - retorno.pontas[i].y) <= .10);
            if (!naOrigem)
            {
                retorno.estavel = undefined;
            }
            else
            {
                const mudouDesdeQueParou = retorno.estavel && pontas.some((ponta, i) =>
                    Math.abs(ponta.x - retorno.estavel.pontas[i].x) > .022
                    || Math.abs(ponta.y - retorno.estavel.pontas[i].y) > .035);
                if (!retorno.estavel || mudouDesdeQueParou)
                {
                    retorno.estavel = { pontas, desde: agora };
                }
                else if (agora - retorno.estavel.desde >= 120)
                {
                    amostras = [{ pontas: retorno.pontas, tempo: agora }];
                    retorno = undefined;
                }
            }
        }
        else
        {
            const anterior = amostras.at(-1);
            if (anterior)
            {
                const salto = pontas.reduce((soma, ponta, i) =>
                    soma + Math.abs(ponta.x - anterior.pontas[i].x), 0) / pontas.length;
                if (agora - anterior.tempo > 180 || salto > .32)
                {
                    amostras = [];
                    toque = undefined;
                }
            }

            amostras = amostras.filter(amostra => agora - amostra.tempo <= 440);
            const referencia = amostras[0];
            amostras.push({ pontas, tempo: agora });

            if (referencia && agora - referencia.tempo >= 40)
            {
                const deslocamentos = pontas.map((ponta, i) => ({
                    x: ponta.x - referencia.pontas[i].x,
                    y: ponta.y - referencia.pontas[i].y
                }));
                const dx = deslocamentos.reduce((soma, ponto) => soma + ponto.x, 0) / pontas.length;
                const dy = deslocamentos.reduce((soma, ponto) => soma + ponto.y, 0) / pontas.length;
                const direcao = Math.sign(dx);
                const larguraPalma = Math.hypot(mao[5].x - mao[17].x, mao[5].y - mao[17].y);
                const limiar = Math.max(.060, Math.min(.105, larguraPalma * .64));
                const quatroDedosJuntos = deslocamentos.every(ponto => ponto.x * direcao >= limiar * .44);

                if (quatroDedosJuntos && Math.abs(dx) >= limiar && Math.abs(dx) >= 1.3 * Math.abs(dy))
                {
                    retorno = { pontas: referencia.pontas, tolerancia: Math.max(.043, limiar * .62) };
                    amostras = [];
                    toque = undefined;
                    aoDeslizar(direcao);
                    return;
                }
            }
        }

        const indicador = extensaoDoDedo(pontosEspaciais, 5);
        const dedosFechados = [9, 13, 17].filter(base => extensaoDoDedo(pontosEspaciais, base) < .85).length;
        if (dedosFechados < 2)
        {
            toque = undefined;
            return;
        }

        if (toque && (Math.abs(x - toque.x) > .065 || Math.abs(y - toque.y) > .085
            || (toque.flexionouEm !== undefined && agora - toque.flexionouEm > 550)))
        {
            toque = undefined;
        }

        if (!toque)
        {
            if (indicador > .89) toque = { x, y, desde: agora };
            return;
        }

        if (indicador < .76 && agora - toque.desde >= 100 && toque.flexionouEm === undefined)
        {
            toque.flexionouEm = agora;
            return;
        }

        if (indicador > .87 && toque.flexionouEm !== undefined && agora - toque.flexionouEm >= 65)
        {
            amostras = [];
            toque = undefined;
            bloquearAte = agora + 900;
            aoTocar();
        }
    };
}

export function criarSeletorDaMao()
{
    let ultimaMao;

    return (maos, lateralidades = []) => {
        if (!maos.length)
        {
            return { indice: -1, reiniciar: true };
        }

        const candidatas = maos.map((mao, indice) => {
            const pulso = mao[0];
            const referencia = mao[9];
            return {
                indice,
                x: (pulso.x + referencia.x) / 2,
                y: (pulso.y + referencia.y) / 2,
                tamanho: Math.hypot(pulso.x - referencia.x, pulso.y - referencia.y),
                lado: lateralidades[indice]?.[0]?.categoryName
            };
        });

        let escolhida = candidatas[0];
        let menorCusto = Infinity;
        let distanciaAcompanhada = Infinity;
        for (const candidata of candidatas)
        {
            const distancia = ultimaMao
                ? Math.hypot(candidata.x - ultimaMao.x, candidata.y - ultimaMao.y)
                : Infinity;
            const trocouLado = ultimaMao?.lado && candidata.lado && ultimaMao.lado !== candidata.lado;
            const custo = distancia <= .25 ? distancia + (trocouLado ? .065 : 0) : 2 - Math.min(1, candidata.tamanho);
            if (custo >= menorCusto) continue;

            menorCusto = custo;
            escolhida = candidata;
            distanciaAcompanhada = distancia;
        }

        const reiniciar = distanciaAcompanhada > .25;
        ultimaMao = escolhida;
        return { indice: escolhida.indice, reiniciar };
    };
}

export async function rastrearGestos(video, signal, aoDeslizar, aoTocar, aoFalhar)
{
    const { FilesetResolver, HandLandmarker } = await import("./camera/vision_bundle.mjs");
    const assets = new URL("./camera/", import.meta.url);
    const files = await FilesetResolver.forVisionTasks(new URL("wasm", assets).href);
    if (signal.aborted) return;

    const detector = await HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: new URL("hand_landmarker.task", assets).href },
        runningMode: "VIDEO",
        numHands: 2
    });

    if (signal.aborted)
    {
        detector.close();
        return;
    }

    const lerGestos = criarLeitorDeGestos(aoDeslizar, aoTocar);
    const selecionarMao = criarSeletorDaMao();
    let quadro;
    let ultimaLeitura = -Infinity;
    let ultimoTempoVideo = -1;

    function lerQuadro(agora)
    {
        if (signal.aborted) return;
        if (agora - ultimaLeitura >= 38 && video.readyState >= 2 && video.currentTime !== ultimoTempoVideo)
        {
            ultimaLeitura = agora;
            ultimoTempoVideo = video.currentTime;

            try
            {
                const resultado = detector.detectForVideo(video, agora);
                const { indice, reiniciar } = selecionarMao(resultado.landmarks, resultado.handedness);
                if (reiniciar) lerGestos(undefined, agora);
                if (indice >= 0) lerGestos(resultado.landmarks[indice], agora, resultado.worldLandmarks?.[indice], reiniciar);
            }
            catch (erro)
            {
                aoFalhar(erro);
                return;
            }
        }
        quadro = requestAnimationFrame(lerQuadro);
    }

    signal.addEventListener("abort", () => {
        cancelAnimationFrame(quadro);
        detector.close();
    }, { once: true });
    quadro = requestAnimationFrame(lerQuadro);
}
