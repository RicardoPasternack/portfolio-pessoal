"use strict";

const conferencia = document.querySelector("#conferencia");
const chegada = document.querySelector("#chegada");
const historico = document.querySelector("#historico");
const status = document.querySelector("#status");
const material = chegada.querySelector("select");
const quantidade = chegada.querySelector("input");
const concluir = conferencia.querySelector("button");
const itens = [...conferencia.querySelectorAll("tbody tr")].map(row => ({
  nome: row.cells[0].textContent,
  previsto: Number(row.cells[1].textContent),
  contagem: row.querySelector("input"),
  diferenca: row.querySelector("output"),
  complemento: 0
}));

function saldo(item) {
  return item.contagem.valueAsNumber + item.complemento - item.previsto;
}

function atualizarDiferencas() {
  for (const item of itens) {
    const diferenca = saldo(item);
    item.diferenca.textContent = Number.isNaN(diferenca) ? "—" : diferenca > 0 ? "+" + diferenca : String(diferenca);
    item.diferenca.dataset.situacao = diferenca < 0 ? "falta" : diferenca > 0 ? "sobra" : "ok";
  }
}

function registrar(texto) {
  const linha = document.createElement("li");
  linha.textContent = texto;
  historico.append(linha);
}

function atualizarChegada() {
  const opcoes = itens.flatMap((item, indice) => saldo(item) < 0 ? [new Option(item.nome, indice)] : []);
  material.replaceChildren(...opcoes);
  chegada.hidden = opcoes.length === 0;
  if (opcoes.length) ajustarQuantidade();
}

function ajustarQuantidade() {
  quantidade.max = -saldo(itens[material.value]);
  quantidade.value = "1";
}

conferencia.addEventListener("input", atualizarDiferencas);
conferencia.addEventListener("submit", event => {
  event.preventDefault();
  if (concluir.disabled) return;
  concluir.disabled = true;
  for (const item of itens) item.contagem.readOnly = true;
  registrar("Conferência inicial: " + itens.map(item => item.nome + " " + item.contagem.value + "/" + item.previsto).join(" · "));
  status.textContent = "Conferência concluída.";
  atualizarChegada();
});

material.addEventListener("change", ajustarQuantidade);
chegada.addEventListener("submit", event => {
  event.preventDefault();
  const item = itens[material.value];
  const unidades = quantidade.valueAsNumber;
  if (chegada.hidden || !item || !Number.isInteger(unidades) || unidades < 1 || unidades > -saldo(item)) return;
  item.complemento += unidades;
  registrar("Nova chegada: " + item.nome + " +" + unidades + " · Saldo pendente: " + (-saldo(item)));
  atualizarDiferencas();
  atualizarChegada();
  status.textContent = "Chegada registrada. " + (chegada.hidden ? "Todas as faltas foram regularizadas." : "Ainda há quantidades pendentes.");
});

conferencia.addEventListener("reset", () => {
  for (const item of itens) {
    item.complemento = 0;
    item.contagem.readOnly = false;
  }
  concluir.disabled = false;
  chegada.hidden = true;
  historico.replaceChildren();
  status.textContent = "";
  queueMicrotask(atualizarDiferencas);
});

atualizarDiferencas();
