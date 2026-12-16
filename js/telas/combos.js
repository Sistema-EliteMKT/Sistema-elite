// Combos de confraternização (ex.: 10 pessoas = 4 pizzas à escolha + 2 refrigerantes 2L por R$ 320).
// O garçom/caixa escolhe os sabores e os refrigerantes. Entra na conta uma linha com o preço do combo
// (não imprime) e cada pizza/refrigerante como item de R$ 0, que sai no papel do setor dele.
import { $, $$, esc, brl, numero, toast, erro, abrirSheet, fecharSheet, cabecalhoSheet, valorCampo } from "../ui.js";
import { D, loja, categoria, vendeEm } from "../regras.js";
import { store } from "../store.js";
import { criar } from "./item.js";

export const COMBOS_PADRAO = [
  { id: "c10", nome: "Combo 10 pessoas", pizzas: 4, refris: 2, preco: 320 },
  { id: "c15", nome: "Combo 15 pessoas", pizzas: 6, refris: 3, preco: 490 },
  { id: "c20", nome: "Combo 20 pessoas", pizzas: 8, refris: 4, preco: 680 },
  { id: "c25", nome: "Combo 25 pessoas", pizzas: 10, refris: 5, preco: 850 },
  { id: "c30", nome: "Combo 30 pessoas", pizzas: 12, refris: 6, preco: 999 },
];
const cfg = () => ({ ativo: loja().combosAtivo !== false, precoMax: Number(loja().combosPrecoMax) || 85, lista: loja().combos || COMBOS_PADRAO });
export const combosAtivos = () => (cfg().ativo ? cfg().lista.filter((c) => c.ativo !== false && c.pizzas > 0) : []);

const pizzasDoCombo = (onde) => D.produtos.filter((p) => p.tipo === "pizza" && p.ativo !== false && vendeEm(p, onde) && Number(p.preco) <= cfg().precoMax)
  .sort((a, b) => (categoria(b.cat)?.grupoPizza || "").localeCompare(categoria(a.cat)?.grupoPizza || "") || // salgadas antes das doces
    a.nome.localeCompare(b.nome, "pt-BR"));
const refris2L = () => D.produtos.filter((p) => p.ativo !== false && /\b2\s*l\b|2\s*litros/i.test(p.nome)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

// Botão do combo na lista de produtos
export const itemCombo = (c) => `<button class="it" data-combo="${esc(c.id)}"><span class="n"><b>🎉 ${esc(c.nome)}</b><small>${c.pizzas} pizzas à escolha${c.refris ? ` + ${c.refris} refrigerantes 2L` : ""}</small></span>
  <span class="p">${brl(c.preco)}</span><span class="plus" aria-hidden="true">+</span></button>`;

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const textoFalta = (f) => [f.pizzas > 0 ? plural(f.pizzas, "pizza", "pizzas") : "", f.refris > 0 ? plural(f.refris, "refrigerante", "refrigerantes") : ""].filter(Boolean).join(" e ");
const LINHA_FALTA = "⏳ Falta escolher: ";

// Completar combo já lançado (ex.: a mesa pediu 3 pizzas e 2 refrigerantes primeiro): escolhe só o que faltava.
// aoFim({ filhos, faltam, det }): quem chama lança os itens novos e atualiza a linha do combo.
export function completarCombo(cab, aoFim, { onde = "mesa" } = {}) {
  const c = { id: cab.combo, nome: cab.nome, pizzas: cab.comboFaltam?.pizzas || 0, refris: cab.comboFaltam?.refris || 0, preco: cab.unit };
  montarCombo(c, null, { onde, completar: cab, aoFim });
}

export function montarCombo(c, aoAdicionar, { onde = "mesa", completar = null, aoFim = null } = {}) {
  const pizzas = pizzasDoCombo(onde), refris = refris2L();
  const opcoes = (lista, vazio) => `<option value="">${vazio}</option>` + [...new Set(lista.map((p) => categoria(p.cat)?.nome || ""))].map((cat) =>
    `<optgroup label="${esc(cat)}">${lista.filter((p) => (categoria(p.cat)?.nome || "") === cat).map((p) => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join("")}</optgroup>`).join("");
  const s = abrirSheet(`${cabecalhoSheet(`🎉 ${c.nome}`, completar ? `Escolha o que faltava: ${textoFalta({ pizzas: c.pizzas, refris: c.refris })}` : `${c.pizzas} pizzas grandes (até ${brl(cfg().precoMax)})${c.refris ? ` + ${c.refris} refrigerantes 2L` : ""} · ${brl(c.preco)}`)}<div class="sh-b combo">
    ${c.pizzas > 0 ? `<div class="grp">Pizzas <small>escolha o sabor de cada uma, ou deixe para depois</small></div>` : ""}
    ${Array.from({ length: c.pizzas }, (_, i) => `<div class="combo-lin"><b>${i + 1}ª</b><div class="combo-sab">
      <select class="in" data-pz="${i}" aria-label="Sabor da pizza ${i + 1}">${opcoes(pizzas, "Escolher depois…")}</select>
      <label class="combo-meio"><input type="checkbox" data-mm="${i}"> meio a meio</label>
      <select class="in" data-pz2="${i}" hidden aria-label="2º sabor da pizza ${i + 1}">${opcoes(pizzas, "2º sabor…")}</select></div></div>`).join("")}
    ${c.refris ? `<div class="grp">Refrigerantes 2L <small>pode deixar para depois</small></div>
    ${Array.from({ length: c.refris }, (_, i) => `<div class="combo-lin"><b>${i + 1}º</b><select class="in" data-rf="${i}" aria-label="Refrigerante ${i + 1}">${opcoes(refris, "Escolher depois…")}</select></div>`).join("")}` : ""}
    <label class="f" for="cObs">Observação</label><input class="in" id="cObs" maxlength="120" placeholder="Ex.: servir tudo junto às 20h">
    <div class="err" id="err"></div>
    <button class="btn pri cheio grande" id="cAdd">${completar ? "<span>Adicionar o que faltava</span>" : `<span>Adicionar combo</span><span>${brl(c.preco)}</span>`}</button></div>`, { nivel: 2, largo: true });
  $$("[data-mm]", s).forEach((x) => (x.onchange = () => { $(`[data-pz2="${x.dataset.mm}"]`, s).hidden = !x.checked; }));
  let foi = false;
  $("#cAdd", s).onclick = () => {
    const prod = (id) => D.produtos.find((p) => p.id === id);
    const esc1 = $$("[data-pz]", s).map((x) => ({ p: prod(x.value), meio: $(`[data-mm="${x.dataset.pz}"]`, s).checked, p2: prod($(`[data-pz2="${x.dataset.pz}"]`, s).value) }));
    const rfs = $$("[data-rf]", s).map((x) => prod(x.value));
    // Pizza sem sabor ou refrigerante sem escolha = "escolher depois" (fica anotado no combo).
    const meioSem = esc1.findIndex((e) => e.p && e.meio && !e.p2);
    if (meioSem >= 0) return ($("#err", s).textContent = `Escolha o 2º sabor da ${meioSem + 1}ª pizza (meio a meio).`);
    const pizzasOk = esc1.filter((e) => e.p), rfsOk = rfs.filter(Boolean);
    const faltam = { pizzas: c.pizzas - pizzasOk.length, refris: c.refris - rfsOk.length };
    if (completar && !pizzasOk.length && !rfsOk.length) return ($("#err", s).textContent = "Escolha pelo menos um item para adicionar.");
    if (foi) return; foi = true;
    const obs = $("#cObs", s).value.trim();
    const marca = `do ${c.nome}`;
    const resumo = [...pizzasOk.map((e) => `• Pizza ${e.meio ? `${e.p.nome} / ${e.p2.nome}` : e.p.nome}`), ...rfsOk.map((r) => `• ${r.nome}`)];
    const linhaFalta = faltam.pizzas > 0 || faltam.refris > 0 ? [LINHA_FALTA + textoFalta(faltam)] : [];
    // Linha que cobra o combo: não imprime (quem prepara recebe cada pizza/refri no papel do setor).
    const cab = { produtoId: `combo-${c.id}`, setor: "cozinha", qtd: 1, obs, nome: c.nome, det: [...resumo, ...linhaFalta], unit: Number(c.preco), unitFixo: true, semImpressao: true, combo: c.id, comboFaltam: linhaFalta.length ? faltam : null, escolhas: null };
    const filhos = [
      ...pizzasOk.map((e) => criar(e.p, { segundo: e.meio ? e.p2 : null, obs })),
      ...rfsOk.map((r) => criar(r, {})),
    ].map((i) => ({ ...i, unit: 0, unitFixo: true, comboDe: c.id, det: [...i.det, marca] }));
    fecharSheet();
    if (completar) { // junta com o que já estava na linha do combo (sem a linha "Falta escolher")
      const antes = (completar.det || []).filter((d) => !String(d).startsWith(LINHA_FALTA));
      return aoFim({ filhos, faltam: linhaFalta.length ? faltam : null, det: [...antes, ...resumo, ...linhaFalta] });
    }
    aoAdicionar(cab);
    filhos.forEach((i) => aoAdicionar(i));
  };
}

// Ajustes: liga/desliga, preço máximo das pizzas e a lista de combos (nome, nº de pizzas, nº de refrigerantes, preço).
export function cardCombos(el) {
  const desenhar = () => {
    const k = cfg();
    el.innerHTML = `<b>🎉 Combos de confraternização</b>
      <p class="muted pq">Aparecem no topo da lista de produtos do garçom e do caixa. O garçom escolhe os sabores; cada pizza sai no papel da cozinha e a conta mostra o valor do combo.</p>
      <div class="sum"><div><span>Situação</span><span>${k.ativo ? "Ligado" : "Desligado"}</span></div><div><span>Pizzas de até</span><span>${brl(k.precoMax)}</span></div>
        ${k.lista.map((c) => `<div><span>${esc(c.nome)} · ${c.pizzas} pizzas + ${c.refris} refri 2L${c.ativo === false ? " (oculto)" : ""}</span><span>${brl(c.preco)}</span></div>`).join("")}</div>
      <div class="linha-btn wrap"><button class="btn pri" id="cbEd">Editar combos</button></div>`;
    $("#cbEd", el).onclick = editar;
  };
  function editar() {
    const k = cfg();
    let itens = k.lista.map((c) => ({ ...c }));
    const s = abrirSheet(`${cabecalhoSheet("Combos de confraternização", "Mude valores, quantidades ou crie combos novos")}<div class="sh-b">
      <label class="combo-meio"><input type="checkbox" id="cbAt" ${k.ativo ? "checked" : ""}> Mostrar os combos para o garçom e o caixa</label>
      <label class="f" for="cbMax">Pizzas de até (R$)</label><input class="in" id="cbMax" inputmode="decimal" value="${valorCampo(k.precoMax)}" style="max-width:140px">
      <div id="cbLinhas"></div>
      <button class="btn ghost sm" id="cbMais">+ Novo combo</button>
      <div class="err" id="err"></div>
      <button class="btn ok cheio" id="cbSalva">Salvar combos</button></div>`, { largo: true });
    const linhas = () => {
      $("#cbLinhas", s).innerHTML = `<div class="combo-ed cab"><span>Nome</span><span>Pizzas</span><span>Refri 2L</span><span>Preço</span><span></span></div>` + itens.map((c, i) => `<div class="combo-ed">
        <input class="in" data-f="nome" data-i="${i}" value="${esc(c.nome)}" aria-label="Nome">
        <input class="in" data-f="pizzas" data-i="${i}" inputmode="numeric" value="${c.pizzas}" aria-label="Pizzas">
        <input class="in" data-f="refris" data-i="${i}" inputmode="numeric" value="${c.refris}" aria-label="Refrigerantes">
        <input class="in" data-f="preco" data-i="${i}" inputmode="decimal" value="${valorCampo(c.preco)}" aria-label="Preço">
        <button class="btn ghost sm" data-del="${i}" aria-label="Apagar">🗑</button></div>`).join("");
      $$("[data-f]", s).forEach((x) => (x.oninput = () => { const c = itens[+x.dataset.i]; c[x.dataset.f] = x.dataset.f === "nome" ? x.value : x.dataset.f === "preco" ? numero(x.value) : Math.max(0, parseInt(x.value, 10) || 0); }));
      $$("[data-del]", s).forEach((b) => (b.onclick = () => { itens.splice(+b.dataset.del, 1); linhas(); }));
    };
    linhas();
    $("#cbMais", s).onclick = () => { itens.push({ id: "c" + Date.now().toString(36), nome: "Combo novo", pizzas: 2, refris: 1, preco: 0 }); linhas(); };
    $("#cbSalva", s).onclick = async (ev) => {
      const ruim = itens.find((c) => !c.nome.trim() || !(c.pizzas > 0) || !(c.preco > 0));
      if (ruim) return ($("#err", s).textContent = "Cada combo precisa de nome, pelo menos 1 pizza e preço.");
      ev.currentTarget.disabled = true;
      try {
        await store.salvar("config", "loja", { combos: itens.map((c) => ({ ...c, nome: c.nome.trim() })), combosAtivo: $("#cbAt", s).checked, combosPrecoMax: numero($("#cbMax", s).value) || 85 });
        fecharSheet(); toast("Combos salvos ✓", "bom"); desenhar();
      } catch (e) { erro(e); ev.currentTarget.disabled = false; }
    };
  }
  desenhar();
}
