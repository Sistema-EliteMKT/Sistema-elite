// Ajustes: atendente virtual (IA) do WhatsApp.
// Liga/desliga e um texto livre com informações para a IA (combos, reservas, promoções, avisos do dia).
// Fica em config/loja (atendenteIA, infoAtendente). A IA lê na hora, sem publicar nada de novo.
import { $, esc, toast, erro, abrirSheet, fecharSheet, cabecalhoSheet } from "../ui.js";
import { loja } from "../regras.js";
import { store } from "../store.js";

const EXEMPLO = `Ex.:
- Reservas para grupos: aceitamos de 10 a 30 pessoas, com 2 dias de antecedência. A equipe confirma pelo WhatsApp.
- Promoção de hoje: na compra de 2 pizzas grandes, refrigerante 2L grátis.
- Não temos rodízio. Temos estacionamento na rua.`;

export function cardAtendente(el) {
  const desenhar = () => {
    const lj = loja();
    const ligado = lj.atendenteIA !== false;
    const info = String(lj.infoAtendente || "").trim();
    el.innerHTML = `<b>🤖 Atendente virtual do WhatsApp (IA)</b>
      <p class="muted pq">A IA responde os clientes no WhatsApp da pizzaria, manda o link do cardápio e faz pedidos. O cardápio, os preços, os horários, os bairros e os combos ela já pega do sistema. Aqui você escreve o que mais ela precisa saber.</p>
      <div class="sum"><div><span>Situação</span><span>${ligado ? "Ligada" : "Desligada"}</span></div></div>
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
