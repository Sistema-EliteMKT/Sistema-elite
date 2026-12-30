// Ajustes: atendente virtual (IA) do WhatsApp.
// Liga/desliga e um texto livre com informações para a IA (combos, reservas, promoções, avisos do dia).
// Pausa (aba Pedidos): enquanto pausada, a IA não atende e cada cliente recebe só um aviso por dia.
// Fica em config/loja (atendenteIA, infoAtendente, iaPausa). A IA lê na hora, sem publicar nada de novo.
import { $, esc, toast, erro, abrirSheet, fecharSheet, cabecalhoSheet } from "../ui.js";
import { loja } from "../regras.js";
import { store } from "../store.js";
import { statusOnline } from "../horario.js";

const EXEMPLO = `Ex.:
- Reservas para grupos: aceitamos de 10 a 30 pessoas, com 2 dias de antecedência. A equipe confirma pelo WhatsApp.
- Promoção de hoje: na compra de 2 pizzas grandes, refrigerante 2L grátis.
- Não temos rodízio. Temos estacionamento na rua.`;

export const AVISO_PAUSA = "Olá! 😊 Hoje estamos fechados. Assim que voltarmos, será um prazer atender você. Obrigado!";

// Barra rápida na aba Pedidos: pausar e voltar.
export function barraIA(el) {
  const lj = loja();
  if (lj.atendenteIA === false) { el.innerHTML = ""; return; } // desligada em Ajustes
  const pausada = !!lj.iaPausa?.ativa;
  el.innerHTML = `<div class="barra-online"><div><b>🤖 Atendente do WhatsApp (IA)</b> <span class="pill ${pausada ? "bad" : "ok"}">${pausada ? "⏸️ Pausada" : "🟢 Respondendo"}</span>${pausada ? `<br><small class="muted">Cada cliente recebe só este aviso, uma vez por dia: “${esc(lj.iaPausa.texto || AVISO_PAUSA)}”</small>` : ""}</div>
    <div class="linha-btn wrap">${pausada ? `<button class="btn ghost sm" data-ia="editar">Mudar mensagem</button><button class="btn ok sm" data-ia="voltar">▶️ Voltar a responder</button>` : `<button class="btn sec sm" data-ia="pausar">⏸️ Pausar IA</button>`}</div></div>`;
  const redesenhar = () => { if (el.isConnected) barraIA(el); };
  const b = (q) => $(`[data-ia="${q}"]`, el);
  if (b("pausar")) b("pausar").onclick = () => abrirPausa(redesenhar);
  if (b("editar")) b("editar").onclick = () => abrirPausa(redesenhar);
  if (b("voltar")) b("voltar").onclick = (ev) => {
    ev.currentTarget.disabled = true;
    store.salvar("config", "loja", { iaPausa: { ativa: false, em: 0, texto: lj.iaPausa.texto || AVISO_PAUSA } })
      .then(() => { toast("IA voltou a responder (em até 2 minutos).", "bom"); redesenhar(); }).catch((e) => { erro(e); redesenhar(); });
  };
}

function abrirPausa(depois) {
  const lj = loja(), pausada = !!lj.iaPausa?.ativa;
  const s = abrirSheet(`${cabecalhoSheet(pausada ? "Mudar mensagem da pausa" : "Pausar a IA do WhatsApp", "A IA para de atender até você clicar em “Voltar a responder”")}<div class="sh-b">
    <label class="f" for="ipTx">Mensagem para quem chamar</label>
    <textarea class="in" id="ipTx" rows="4" maxlength="600">${esc(lj.iaPausa?.texto || AVISO_PAUSA)}</textarea>
    <p class="muted pq">Cada cliente recebe essa mensagem uma vez por dia. O resto a equipe responde pelo celular, se quiser. Vale em até 2 minutos.</p>
    ${statusOnline(lj).aberto ? `<p class="pq"><b>⚠️ O cardápio online está aberto agora.</b> Pausar a IA não fecha o cardápio: se a loja não vai abrir, feche também em “Cardápio online”.</p>` : ""}
    <div class="err" id="err"></div>
    <button class="btn ok cheio" id="ipOk">${pausada ? "Salvar mensagem" : "⏸️ Pausar agora"}</button></div>`);
  $("#ipOk", s).onclick = async (ev) => {
    const bt = ev.currentTarget, texto = $("#ipTx", s).value.trim().slice(0, 600);
    if (!texto) { $("#err", s).textContent = "Escreva a mensagem que o cliente vai receber."; return; }
    bt.disabled = true;
    try {
      await store.salvar("config", "loja", { iaPausa: { ativa: true, em: pausada ? lj.iaPausa.em : Date.now(), texto } });
      fecharSheet(); toast(pausada ? "Mensagem atualizada ✓" : "IA pausada ✓", "bom"); depois();
    } catch (e) { erro(e); bt.disabled = false; }
  };
}

export function cardAtendente(el) {
  const desenhar = () => {
    const lj = loja();
    const ligado = lj.atendenteIA !== false;
    const info = String(lj.infoAtendente || "").trim();
    el.innerHTML = `<b>🤖 Atendente virtual do WhatsApp (IA)</b>
      <p class="muted pq">A IA responde os clientes no WhatsApp da pizzaria, manda o link do cardápio e faz pedidos. O cardápio, os preços, os horários, os bairros e os combos ela já pega do sistema. Aqui você escreve o que mais ela precisa saber.</p>
      <div class="sum"><div><span>Situação</span><span>${!ligado ? "Desligada" : lj.iaPausa?.ativa ? "Pausada (volte na aba Pedidos)" : "Ligada"}</span></div></div>
      <p class="muted pq" style="white-space:pre-wrap">${info ? esc(info) : "Nenhuma informação extra ainda."}</p>
      <div class="linha-btn wrap"><button class="btn pri" id="iaEd">Editar informações</button></div>`;
    $("#iaEd", el).onclick = editar;
  };
  function editar() {
    const lj = loja();
    const s = abrirSheet(`${cabecalhoSheet("Atendente virtual (IA)", "O que a IA precisa saber além do cardápio")}<div class="sh-b">
      <label class="combo-meio"><input type="checkbox" id="iaAt" ${lj.atendenteIA !== false ? "checked" : ""}> IA ligada (responde os clientes no WhatsApp)</label>
      <label class="f" for="iaTx">Informações para a IA</label>
      <textarea class="in" id="iaTx" rows="10" maxlength="3000" placeholder="${esc(EXEMPLO)}">${esc(lj.infoAtendente || "")}</textarea>
      <p class="muted pq">Escreva como se estivesse explicando para um atendente novo. Vale para as próximas mensagens (em até 2 minutos).</p>
      <div class="err" id="err"></div>
      <button class="btn ok cheio" id="iaSalva">Salvar</button></div>`, { largo: true });
    $("#iaSalva", s).onclick = async (ev) => {
      ev.currentTarget.disabled = true;
      try {
        await store.salvar("config", "loja", { atendenteIA: $("#iaAt", s).checked, infoAtendente: $("#iaTx", s).value.trim().slice(0, 3000) });
        fecharSheet(); toast("Atendente atualizado ✓", "bom"); desenhar();
      } catch (e) { erro(e); ev.currentTarget.disabled = false; }
    };
  }
  desenhar();
}
