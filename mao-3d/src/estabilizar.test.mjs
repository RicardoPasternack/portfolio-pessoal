import test from "node:test";
import assert from "node:assert/strict";
import { criarEstabilizador } from "./estabilizar.js";

function mao()
{
    const pts = [{ x: 0, y: 0, z: 0 }];
    for (let dedo = 0; dedo < 5; dedo++)
    {
        for (let junta = 0; junta < 4; junta++)
        {
            pts.push({ x: (dedo - 2) * .025, y: .04 + .026 * junta, z: 0 });
        }
    }
    return pts;
}

function imagem(pontos)
{
    return pontos.map(p => ({ x: .5 + p.x, y: .5 + p.y }));
}

const lado = { categoryName: "Left" };

test("ruído de profundidade e salto isolado não movem a mão parada", () => {
    const amostra = mao();
    const ler = criarEstabilizador();
    const original = structuredClone(ler(amostra, lado, 0, imagem(amostra), 1).pontos);
    for (let i = 1; i <= 20; i++)
    {
        const tremor = amostra.map((p, j) => ({ ...p, z: (i + j) % 2 ? .026 : -.028 }));
        const quadro = imagem(amostra);
        quadro[8].x += .026;
        assert.deepEqual(ler(tremor, lado, i * 42, quadro, 1).pontos, original);
    }
});

test("movimento consistente do indicador não mexe nos outros dedos", () => {
    const amostra = mao();
    const ler = criarEstabilizador();
    const original = structuredClone(ler(amostra, lado, 0, imagem(amostra), 1).pontos);
    const curva = amostra.map((p, i) => [6, 7, 8].includes(i) ? { ...p, x: p.x + .025 } : { ...p, z: .021 * i / 21 });
    let atual;
    for (let i = 1; i <= 8; i++) atual = ler(curva, lado, i * 42, imagem(curva), 1).pontos;
    assert.ok(atual[8].x > original[8].x + .01);
    for (const i of [4, 5, 12, 16, 20]) assert.deepEqual(atual[i], original[i]);
});

test("a pose bimanual não depende do rótulo mudar temporariamente", () => {
    const ler = criarEstabilizador();
    const pontos = mao();
    ler(pontos, lado, 0, imagem(pontos), 1);
    assert.equal(ler(pontos, { categoryName: "Right" }, 420, imagem(pontos), 1).lado, "Left");
});

test("deixa a palma responder a um giro consistente por mais de um quadro", () => {
    const ler = criarEstabilizador();
    const pontos = mao();
    const original = structuredClone(ler(pontos, lado, 0, imagem(pontos), 1).pontos);
    const gira = pontos.map(p => ({ ...p, x: -p.y, y: p.x }));
    let atual;
    for (let i = 1; i <= 12; i++) atual = ler(gira, lado, i * 42, imagem(gira), 1).pontos;
    assert.ok(Math.abs(atual[9].x - original[9].x) > .015);
});
