const PALMA = [0, 5, 9, 13, 17];
const DEDOS = [[1, 2, 3, 4], [6, 7, 8], [10, 11, 12], [14, 15, 16], [18, 19, 20]];
const EIXOS = ["x", "y", "z"];

function criarCanal(forma)
{
    return { referencia: forma, movimentoAte: -Infinity };
}

function confirmarMovimento(canal, indices, forma, agora, limiar, minimo)
{
    const vetores = indices.map(i => [
        forma[i][0] - canal.referencia[i][0],
        forma[i][1] - canal.referencia[i][1]
    ]);
    const acimaDoLimiar = vetores.filter(v => Math.hypot(...v) >= limiar).length;
    if (acimaDoLimiar < minimo)
    {
        canal.candidato = undefined;
        return agora <= canal.movimentoAte;
    }

    if (!canal.candidato)
    {
        canal.candidato = { vetores, desde: agora };
        return agora <= canal.movimentoAte;
    }

    const coerentes = vetores.filter(([x, y], i) => {
        const [a, b] = canal.candidato.vetores[i];
        return Math.hypot(x, y) >= limiar && x * a + y * b > limiar * limiar * .4;
    }).length;

    if (coerentes < minimo)
    {
        canal.candidato = { vetores, desde: agora };
        return agora <= canal.movimentoAte;
    }

    if (agora - canal.candidato.desde >= 35)
    {
        canal.referencia = forma;
        canal.candidato = undefined;
        canal.movimentoAte = agora + 100;
    }

    return agora <= canal.movimentoAte;
}

export function criarEstabilizador()
{
    let pontos, palma, dedos, lado, ultima = -Infinity;
    let amostras = [];

    return function estabilizar(amostra, classificacao, agora, imagem, aspecto)
    {
        const dt = Math.min(.10, (agora - ultima) / 1000);
        const reiniciar = agora - ultima > 780;
        ultima = agora;
        if (reiniciar)
        {
            pontos = undefined;
            amostras = [];
        }

        lado ??= classificacao.categoryName;
        const largura = Math.hypot(...EIXOS.map(k => amostra[5][k] - amostra[17][k]));
        if (largura < .0001) return null;

        const centro = PALMA.reduce(([x, y], i) =>
            [x + imagem[i].x / PALMA.length, y + imagem[i].y / PALMA.length], [0, 0]);
        const escala = Math.max(.001,
            Math.hypot((imagem[9].x - imagem[0].x) * aspecto, imagem[9].y - imagem[0].y),
            Math.hypot((imagem[5].x - imagem[17].x) * aspecto, imagem[5].y - imagem[17].y));
        const forma = imagem.map(p => [(p.x - centro[0]) * aspecto / escala, (p.y - centro[1]) / escala]);
        const relativas = amostra.map(p => ({
            x: p.x - amostra[0].x,
            y: p.y - amostra[0].y,
            z: p.z - amostra[0].z
        }));

        amostras.push(relativas);
        if (amostras.length > 3) amostras.shift();
        if (!pontos)
        {
            pontos = relativas.map(p => ({ ...p }));
            palma = criarCanal(forma);
            dedos = DEDOS.map(() => criarCanal(forma));
            return { pontos, lado };
        }

        function mover(indices)
        {
            for (const i of indices)
            {
                for (const eixo of EIXOS)
                {
                    const valores = amostras.map(a => a[i][eixo]).sort((a, b) => a - b);
                    const alvo = valores[Math.floor(valores.length / 2)];
                    const delta = alvo - pontos[i][eixo];
                    if (Math.abs(delta) < largura * .012) continue;
                    const ganho = -Math.expm1(-dt * 23);
                    const limite = largura * 5 * dt;
                    pontos[i][eixo] += Math.max(-limite, Math.min(limite, delta * ganho));
                }
            }
        }

        const palmaMoveu = confirmarMovimento(palma, PALMA, forma, agora, .075, 3);
        if (palmaMoveu) mover(PALMA);

        DEDOS.forEach((indices, i) => {
            const dedoMoveu = confirmarMovimento(dedos[i], indices, forma, agora, .085, 2);
            if (palmaMoveu || dedoMoveu) mover(indices);
        });

        return { pontos, lado };
    };
}
