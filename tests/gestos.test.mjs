import test from "node:test";
import assert from "node:assert/strict";
import { criarLeitorDeGestos } from "../gestos.js";

function mao(deslocamento = 0, flexionado = false, fecharOutros = false)
{
    const pontos = Array.from({ length: 21 }, () => ({ x: .5, y: .5, z: 0 }));
    for (const [dedo, base] of [5, 9, 13, 17].entries())
    {
        const x = .5 + (dedo - 1.5) * .035;
        const fechado = dedo === 0 ? flexionado : fecharOutros;
        pontos[base] = { x, y: .5, z: 0 };
        pontos[base + 1] = { x, y: .46, z: 0 };
        pontos[base + 2] = { x, y: .43, z: fechado ? .04 : 0 };
        pontos[base + 3] = { x: x - deslocamento, y: fechado ? .468 : .404, z: fechado ? .052 : 0 };
    }
    return pontos;
}

for (const direcao of [-1, 1])
{
    test("ignora retorno lento e aceita novo gesto após estabilizar (" + direcao + ")", () => {
        const vistos = [];
        const ler = criarLeitorDeGestos(valor => vistos.push(valor), () => assert.fail("Toque inesperado"));
        const quadro = (posicao, tempo) => ler(mao(posicao * direcao), tempo);

        quadro(0, 0);
        quadro(.082, 95);
        quadro(.125, 165);
        quadro(.12, 680);
        quadro(.095, 800);
        quadro(.065, 920);
        quadro(.039, 1040);
        quadro(.012, 1110);
        quadro(.007, 1170);
        quadro(.005, 1240);
        quadro(.003, 1310);
        assert.deepEqual(vistos, [direcao]);

        quadro(-.081, 1420);
        assert.deepEqual(vistos, [direcao, -direcao]);
    });
}

test("perder o rastreio brevemente não conta o retorno como outro gesto", () => {
    const vistos = [];
    const ler = criarLeitorDeGestos(valor => vistos.push(valor), () => assert.fail("Toque inesperado"));
    ler(mao(), 0);
    ler(mao(.09), 100);
    ler(undefined, 700);
    ler(undefined, 751);
    ler(mao(.102), 810);
    ler(mao(.06), 893);
    ler(mao(.01), 981);
    ler(mao(), 1050);
    ler(mao(), 1140);
    assert.deepEqual(vistos, [1]);

    ler(mao(.09), 1220);
    assert.deepEqual(vistos, [1, 1]);
});

test("um novo enquadramento só rearma após o reposicionamento estabilizar", () => {
    const vistos = [];
    const ler = criarLeitorDeGestos(valor => vistos.push(valor), () => assert.fail("Toque inesperado"));
    ler(mao(), 0);
    ler(mao(.09), 100);
    ler(undefined, 650);
    ler(undefined, 1180);
    ler(mao(.14), 1230);
    ler(mao(.147), 1300);
    ler(mao(.151), 1364);
    assert.deepEqual(vistos, [1]);

    ler(mao(.235), 1480);
    assert.deepEqual(vistos, [1, 1]);
});

test("o indicador ainda abre o cartão quando a mão está parada após um deslize", () => {
    const vistos = [];
    const ler = criarLeitorDeGestos(valor => vistos.push(valor), () => vistos.push("toque"));
    ler(mao(), 0);
    ler(mao(.09), 100);
    ler(mao(.09, false, true), 215, mao(0, false, true));
    ler(mao(.09, true, true), 340, mao(0, true, true));
    ler(mao(.09, false, true), 445, mao(0, false, true));
    assert.deepEqual(vistos, [1, "toque"]);
});
