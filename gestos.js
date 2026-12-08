const PONTOS_PALMA = [0, 5, 9, 13, 17];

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
    let ancora;
    let toque;
    let bloquearAte = -Infinity;

    return (mao, agora, pontosEspaciais = mao) => {
        if (!mao)
        {
            ancora = undefined;
            toque = undefined;
            return;
        }
        if (agora < bloquearAte) return;

        // As coordenadas seguem o espelho da câmera frontal.
        const x = 1 - PONTOS_PALMA.reduce((soma, i) => soma + mao[i].x, 0) / PONTOS_PALMA.length;
        const y = PONTOS_PALMA.reduce((soma, i) => soma + mao[i].y, 0) / PONTOS_PALMA.length;

        if (!ancora || agora - ancora.tempo > 630) ancora = { x, y, tempo: agora };

        const dx = x - ancora.x;
        const dy = y - ancora.y;
        if (Math.abs(dx) >= .15 && Math.abs(dx) >= 1.45 * Math.abs(dy))
        {
            ancora = undefined;
            toque = undefined;
            bloquearAte = agora + 680;
            aoDeslizar(Math.sign(dx));
            return;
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
            ancora = undefined;
            toque = undefined;
            bloquearAte = agora + 900;
            aoTocar();
        }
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
        numHands: 1
    });

    if (signal.aborted)
    {
        detector.close();
        return;
    }

    const lerGestos = criarLeitorDeGestos(aoDeslizar, aoTocar);
    let quadro;
    let ultimaLeitura = -Infinity;
    let ultimoTempoVideo = -1;

    function lerQuadro(agora)
    {
        if (signal.aborted) return;
        if (agora - ultimaLeitura >= 54 && video.readyState >= 2 && video.currentTime !== ultimoTempoVideo)
        {
            ultimaLeitura = agora;
            ultimoTempoVideo = video.currentTime;

            try
            {
                const resultado = detector.detectForVideo(video, agora);
                lerGestos(resultado.landmarks[0], agora, resultado.worldLandmarks[0]);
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
