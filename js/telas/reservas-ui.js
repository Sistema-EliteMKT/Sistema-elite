// Aba Reservas do caixa: calendário do mês, lista do dia, nova reserva, aceitar/recusar,
// aviso na tela (pop-up) enquanto houver reserva esperando, e os ajustes (mesas, horários, duração).
// As reservas do WhatsApp entram como "pendente" (o atendente de IA só registra); a equipe aceita aqui.
import { $, $$, esc, hoje, toast, erro, bip, confirmar, pedirTexto, abrirSheet, fecharSheet, cabecalhoSheet, numero } from "../ui.js";
import { D, loja, aoMudar } from "../regras.js";
import { store } from "../store.js";
import { cfgReservas, cabe, horariosDoDia, resumoDoDia, mesasPara, dataBonita, picoOcupado, DIAS_CURTO, MESES, SEGURA } from "../reservas.js";
import { combosAtivos } from "./combos.js";

const SEM_PRAZO = { dia: "0000-00-00", min: 0 }; // a equipe pode aceitar/lançar em cima da hora (só a capacidade avisa)
const pad = (n) => String(n).padStart(2, "0");
const iso = (a, m, d) => `${a}-${pad(m + 1)}-${pad(d)}`;
const todas = () => D.reservas || [];
const SIT = { pendente: ["Aguardando aceite", "warn"], confirmada: ["Confirmada", "ok"], recusada: ["Recusada", "bad"], cancelada: ["Cancelada", "bad"], concluida: ["Compareceu", "ok"], nao_veio: ["Não veio", "bad"] };
const ORIGEM = { whatsapp: "🤖 WhatsApp", equipe: "👤 Equipe" };
const digitos = (t) => String(t || "").replace(/\D/g, "");
const foneWa = (r) => { const d = r.whatsapp || digitos(r.telefone); return d ? (d.length <= 11 ? "55" + d : d) : ""; };

const estado = { ano: new Date().getFullYear(), mes: new Date().getMonth(), dia: hoje() };
export function selecionarDiaReservas(data) { estado.dia = data; const [a, m] = data.split("-").map(Number); estado.ano = a; estado.mes = m - 1; }
export const reservasPendentes = () => todas().filter((r) => r.status === "pendente" && r.data >= hoje());

// ---------------------------------------------------------------- ações (valem na aba e no pop-up)
async function checarCapacidade(r, c) {
  const v = cabe(todas(), { data: r.data, hora: r.hora, pessoas: r.pessoas, ignorarId: r.id }, c, SEM_PRAZO);
  if (v.ok) return true;
  return confirmar("Não bate com as mesas", `${v.motivo} Aceitar mesmo assim?`, { ok: "Aceitar mesmo assim" });
}
export async function aceitarReserva(r, usuario) {
  const c = cfgReservas(loja());
  if (!(await checarCapacidade(r, c))) return false;
  // A equipe diz em qual mesa (ou mesas) o grupo vai ficar; pode deixar em branco e definir depois.
  const mesa = await pedirTexto("Em qual mesa vai ficar?", "Número da mesa (ex.: 20 ou 20, 21, 22). Pode deixar em branco.", { valor: r.mesaNum || "", ok: "Aceitar reserva" });
  if (mesa == null) return false;
  await store.salvar("reservas", r.id, { status: "confirmada", confirmadoEm: Date.now(), confirmadoPor: usuario?.nome || "", mesaNum: mesa });
  toast("Reserva confirmada ✓", "bom");
  return true;
}
export async function trocarMesaReserva(r) {
  const mesa = await pedirTexto(`Mesa de ${r.nome}`, "Número da mesa (ex.: 20 ou 20, 21, 22). Deixe em branco para tirar.", { valor: r.mesaNum || "", ok: "Salvar mesa" });
  if (mesa == null) return false;
  await store.salvar("reservas", r.id, { mesaNum: mesa });
  toast(mesa ? `Mesa ${mesa} ✓` : "Mesa retirada", "bom");
  return true;
}
const mesaTxt = (r) => String(r.mesaNum || "").trim();
export async function recusarReserva(r, usuario) {
  const motivo = await pedirTexto("Recusar reserva", "Motivo (para avisar o cliente)", { ok: "Recusar" });
  if (motivo == null) return false;
  await store.salvar("reservas", r.id, { status: "recusada", motivo: motivo || "", recusadoEm: Date.now(), recusadoPor: usuario?.nome || "" });
  toast("Reserva recusada");
  return true;
}
const textoZap = (r) => {
  const nome = (loja().nome || "Pizzaria Amarílis").trim();
  const q = `${dataBonita(r.data)} às ${r.hora} para ${r.pessoas} pessoa${r.pessoas > 1 ? "s" : ""}`;
  if (r.status === "confirmada") return `Olá, ${r.nome}! Sua reserva na ${nome} está *confirmada*: ${q}.${r.combo ? ` (${r.combo})` : ""} Te esperamos! 🍕`;
  return `Olá, ${r.nome}! Infelizmente não conseguimos confirmar a sua reserva para ${q}${r.motivo ? ` (${r.motivo})` : ""}. Podemos tentar outro dia ou horário?`;
};
const linkZap = (r) => (foneWa(r) ? `https://wa.me/${foneWa(r)}?text=${encodeURIComponent(textoZap(r))}` : "");

// ---------------------------------------------------------------- cartão de uma reserva
function cartao(r, c, { somenteVer = false } = {}) {
  const [rot, cor] = SIT[r.status] || [r.status, ""];
  const lotou = r.status === "pendente" && !cabe(todas(), { data: r.data, hora: r.hora, pessoas: r.pessoas, ignorarId: r.id }, c, SEM_PRAZO).ok;
  const zap = !somenteVer && (r.status === "confirmada" || r.status === "recusada") ? linkZap(r) : "";
  const ativa = r.status === "pendente" || r.status === "confirmada";
  const mesaLinha = ativa ? `<small class="rs-mesa ${mesaTxt(r) ? "" : "sem"}">🪑 ${mesaTxt(r) ? `Mesa ${esc(mesaTxt(r))}` : "Mesa ainda não definida"}</small>` : "";
  const acoes = somenteVer ? "" : r.status === "pendente"
    ? `<button class="btn ok" data-ra="aceitar" data-id="${r.id}">Aceitar</button><button class="btn ghost" data-ra="recusar" data-id="${r.id}">Recusar</button>`
    : r.status === "confirmada"
      ? `<button class="btn ok sm" data-ra="chegou" data-id="${r.id}">Chegou</button><button class="btn ghost sm" data-ra="naoveio" data-id="${r.id}">Não veio</button><button class="btn ghost sm" data-ra="cancelar" data-id="${r.id}">Cancelar</button>`
      : "";
  return `<article class="rs-card rs-${r.status}">
    <div class="rs-h"><b class="rs-hora">${esc(r.hora)}</b><span class="rs-quem"><b>${esc(r.nome)}</b><small>${r.pessoas} pessoa${r.pessoas > 1 ? "s" : ""} · ${mesasPara(r.pessoas, c)} mesa${mesasPara(r.pessoas, c) > 1 ? "s" : ""}</small></span><span class="pill ${cor}">${rot}</span></div>
    ${mesaLinha}
    ${r.combo ? `<small>🎉 ${esc(r.combo)}</small>` : ""}
    ${r.obs ? `<small class="obs">Obs: ${esc(r.obs)}</small>` : ""}
    ${somenteVer ? "" : `<small class="muted">${esc(r.telefone || "")} · ${ORIGEM[r.origem] || ""}${r.confirmadoPor ? ` · aceita por ${esc(r.confirmadoPor)}` : ""}${r.motivo ? ` · motivo: ${esc(r.motivo)}` : ""}</small>`}
    ${lotou && !somenteVer ? `<small class="ruim-txt">⚠️ Já não cabe mais nas mesas desse horário. Confira antes de aceitar.</small>` : ""}
    <div class="rs-a">${acoes}${zap ? `<a class="btn sec sm" href="${esc(zap)}" target="_blank" rel="noopener">💬 Avisar no WhatsApp</a>` : ""}${!somenteVer && ativa ? `<button class="btn ghost sm" data-ra="mesa" data-id="${r.id}">🪑 ${mesaTxt(r) ? "Trocar mesa" : "Definir mesa"}</button><button class="btn ghost sm" data-ra="editar" data-id="${r.id}">Editar</button>` : ""}</div>
  </article>`;
}

// ---------------------------------------------------------------- a aba
export function abaReservas(el, { usuario, somenteVer = false } = {}) {
  const c = cfgReservas(loja());
  const rs = todas();
  const naFila = rs.filter((r) => SEGURA(r));
  const doMes = (a, m) => { const por = new Map(); for (const r of naFila) if (r.data.startsWith(`${a}-${pad(m + 1)}`)) (por.get(r.data) || por.set(r.data, []).get(r.data)).push(r); return por; };
  const por = doMes(estado.ano, estado.mes);
  const primeiro = new Date(estado.ano, estado.mes, 1).getDay(), nDias = new Date(estado.ano, estado.mes + 1, 0).getDate();
  const celulas = [...Array(primeiro).fill(`<span class="rs-vazio"></span>`)];
  for (let d = 1; d <= nDias; d++) {
    const dia = iso(estado.ano, estado.mes, d), lista = por.get(dia) || [];
    const pend = lista.filter((r) => r.status === "pendente").length;
    const res = lista.length ? resumoDoDia(rs, dia, c) : null;
    const lot = res ? Math.min(1, res.pico / c.mesas) : 0;
    const fechado = (c.diasFechados || []).includes(new Date(estado.ano, estado.mes, d).getDay());
    celulas.push(`<button class="rs-dia${dia === hoje() ? " hoje" : ""}${dia === estado.dia ? " sel" : ""}${dia < hoje() ? " passou" : ""}${fechado ? " fechado" : ""}" data-d="${dia}" aria-label="${dataBonita(dia)}${lista.length ? `, ${lista.length} reservas` : ""}">
      <b>${d}</b>${lista.length ? `<span class="rs-n">${lista.length}</span>` : ""}${pend ? `<i class="rs-pend" title="${pend} aguardando"></i>` : ""}
      ${lista.length ? `<em class="rs-barra"><u style="width:${Math.round(lot * 100)}%;background:${lot >= 0.9 ? "var(--bad)" : lot >= 0.6 ? "var(--warn)" : "var(--ok)"}"></u></em>` : ""}</button>`);
  }
  const doDia = rs.filter((r) => r.data === estado.dia).sort((a, b) => (a.status === "pendente" ? 0 : 1) - (b.status === "pendente" ? 0 : 1) || a.hora.localeCompare(b.hora));
  const ativos = doDia.filter((r) => SEGURA(r)), outros = doDia.filter((r) => !SEGURA(r));
  const res = resumoDoDia(rs, estado.dia, c);
  const pendTotal = reservasPendentes().length;
  el.innerHTML = `${D.reservasErro ? `<div class="aviso-desvio" role="alert"><span>⚠️ Não foi possível ler as reservas (${esc(D.reservasErro)}). O dono precisa publicar as regras novas do banco.</span></div>` : ""}
    ${!c.ativo ? `<div class="aviso-desvio" role="status"><span>As reservas estão desligadas (Ajustes > Reservas). O atendente não aceita novas.</span></div>` : ""}
    ${pendTotal ? `<div class="rs-alerta" role="status">🔔 <b>${pendTotal}</b> reserva${pendTotal > 1 ? "s" : ""} aguardando aceite</div>` : ""}
    <div class="rs-layout">
      <section class="card rs-cal">
        <div class="rs-mes"><button class="btn ghost sm" data-mm="-1" aria-label="Mês anterior">‹</button><b>${MESES[estado.mes]} ${estado.ano}</b><button class="btn ghost sm" data-mm="1" aria-label="Próximo mês">›</button><button class="btn ghost sm" data-hoje>Hoje</button></div>
        <div class="rs-sem">${DIAS_CURTO.map((d) => `<span>${d}</span>`).join("")}</div>
        <div class="rs-grade">${celulas.join("")}</div>
        <small class="muted">Dias em cinza: sem reserva. O número é de reservas no dia. 🟠 = aguardando aceite. A barra mostra quanto das ${c.mesas} mesas reservadas está ocupado.</small>
      </section>
      <section class="card rs-dia-painel">
        <div class="card-h"><div><b>${dataBonita(estado.dia)}</b><small class="muted"> ${res.reservas ? `${res.reservas} reserva${res.reservas > 1 ? "s" : ""} · ${res.pessoas} pessoas · até ${res.pico}/${c.mesas} mesas${res.pico > c.mesas ? ` <b class="ruim-txt">⚠️ passou do limite</b>` : ""}` : "nenhuma reserva"}</small></div>
          ${somenteVer ? "" : `<button class="btn pri" id="rsNova">+ Nova reserva</button>`}</div>
        ${ativos.map((r) => cartao(r, c, { somenteVer })).join("") || `<p class="vazio">Nenhuma reserva ativa neste dia.</p>`}
        ${outros.length ? `<details class="track-itens"><summary>Recusadas, canceladas e concluídas (${outros.length})</summary>${outros.map((r) => cartao(r, c, { somenteVer })).join("")}</details>` : ""}
      </section>
    </div>`;
  $$("[data-d]", el).forEach((b) => (b.onclick = () => { estado.dia = b.dataset.d; abaReservas(el, { usuario, somenteVer }); }));
  $$("[data-mm]", el).forEach((b) => (b.onclick = () => { const d = new Date(estado.ano, estado.mes + +b.dataset.mm, 1); estado.ano = d.getFullYear(); estado.mes = d.getMonth(); abaReservas(el, { usuario, somenteVer }); }));
  $("[data-hoje]", el).onclick = () => { selecionarDiaReservas(hoje()); abaReservas(el, { usuario, somenteVer }); };
  if ($("#rsNova", el)) $("#rsNova", el).onclick = () => formReserva(null, usuario);
  $$("[data-ra]", el).forEach((b) => (b.onclick = async () => {
    const r = todas().find((x) => x.id === b.dataset.id);
    if (!r) return;
    try {
      const a = b.dataset.ra;
      if (a === "aceitar") await aceitarReserva(r, usuario);
      else if (a === "recusar") await recusarReserva(r, usuario);
      else if (a === "editar") formReserva(r, usuario);
      else if (a === "mesa") await trocarMesaReserva(r);
      else if (a === "chegou") { await store.salvar("reservas", r.id, { status: "concluida", concluidaEm: Date.now() }); toast("Marcada como compareceu", "bom"); }
      else if (a === "naoveio") { if (await confirmar("Não veio?", `Marcar que ${r.nome} não veio. A mesa volta a ficar livre.`, { ok: "Não veio" })) await store.salvar("reservas", r.id, { status: "nao_veio" }); }
      else if (a === "cancelar") { if (await confirmar("Cancelar reserva", `Cancelar a reserva de ${r.nome} (${r.hora})?`, { ok: "Cancelar reserva", perigo: true })) { await store.salvar("reservas", r.id, { status: "cancelada", canceladaEm: Date.now() }); toast("Reserva cancelada"); } }
    } catch (e) { erro(e); }
  }));
}

// ---------------------------------------------------------------- nova reserva / editar
function formReserva(r, usuario) {
  const c = cfgReservas(loja());
  const combos = combosAtivos();
  const s = abrirSheet(`${cabecalhoSheet(r ? "Editar reserva" : "Nova reserva", "Para quem reservou por telefone, no balcão ou boca a boca")}<div class="sh-b">
    <label class="f" for="rN">Nome</label><input class="in" id="rN" maxlength="80" value="${esc(r?.nome || "")}">
    <label class="f" for="rT">Telefone / WhatsApp</label><input class="in" id="rT" inputmode="tel" maxlength="20" value="${esc(r?.telefone || "")}" placeholder="(19) 99999-9999">
    <div class="opts dois"><div><label class="f" for="rD">Data</label><input class="in" id="rD" type="date" value="${esc(r?.data || estado.dia)}"></div>
      <div><label class="f" for="rP">Pessoas</label><input class="in" id="rP" type="number" min="1" max="${c.maxPessoas}" inputmode="numeric" value="${r?.pessoas || 2}"></div></div>
    <label class="f" for="rH">Horário</label><input class="in" id="rH" type="time" step="900" value="${esc(r?.hora || "")}">
    <div class="chips quebra" id="rSlots" role="group" aria-label="Horários livres"></div>
    <div id="rAviso"></div>
    ${combos.length ? `<label class="f" for="rC">Combo de confraternização</label><select class="in" id="rC"><option value="">Sem combo</option>${combos.map((x) => `<option ${r?.combo === x.nome ? "selected" : ""}>${esc(x.nome)}</option>`).join("")}</select>` : ""}
    <label class="f" for="rM">Mesa(s) <small class="muted">(opcional, dá para definir depois)</small></label><input class="in" id="rM" maxlength="40" value="${esc(r?.mesaNum || "")}" placeholder="Ex.: 20 ou 20, 21, 22">
    <label class="f" for="rO">Observação</label><input class="in" id="rO" maxlength="200" value="${esc(r?.obs || "")}" placeholder="Ex.: aniversário, cadeirinha de bebê">
    <div class="err" id="err"></div><button class="btn ok cheio grande" id="rSalva">${r ? "Salvar alteração" : "Salvar reserva"}</button></div>`, { largo: true });
  const dados = () => ({ data: $("#rD", s).value, hora: $("#rH", s).value, pessoas: parseInt($("#rP", s).value, 10) || 0 });
  const mostrar = () => {
    const d = dados();
    if (!d.data) return;
    const hs = horariosDoDia(todas(), { ...d, pessoas: d.pessoas || 2, ignorarId: r?.id }, c, SEM_PRAZO);
    $("#rSlots", s).innerHTML = hs.map((h) => `<button type="button" class="chip" data-h="${h.hora}" aria-pressed="${d.hora === h.hora}" ${h.ok ? "" : 'style="opacity:.45"'}>${h.hora}${h.ok ? "" : " ✕"}</button>`).join("");
    $$("[data-h]", s).forEach((b) => (b.onclick = () => { $("#rH", s).value = b.dataset.h; mostrar(); }));
    const v = d.hora ? cabe(todas(), { ...d, ignorarId: r?.id }, c, SEM_PRAZO) : null;
    $("#rAviso", s).innerHTML = !v ? "" : v.ok ? `<p class="ok-txt">✓ Cabe: ${v.livres} mesa${v.livres > 1 ? "s" : ""} livre${v.livres > 1 ? "s" : ""} nesse horário (o grupo usa ${v.precisa}).</p>` : `<p class="ruim-txt">⚠️ ${esc(v.motivo)}</p>`;
  };
  ["rD", "rP", "rH"].forEach((id) => $("#" + id, s).addEventListener("input", mostrar));
  mostrar();
  $("#rSalva", s).onclick = async (ev) => {
    const d = dados(), nome = $("#rN", s).value.trim(), tel = $("#rT", s).value.trim();
    const erroMsg = !nome ? "Coloque o nome." : digitos(tel).length < 10 ? "Coloque o telefone com DDD." : !d.data ? "Escolha a data." : !d.hora ? "Escolha o horário." : !(d.pessoas >= 1) ? "Informe quantas pessoas." : "";
    if (erroMsg) return ($("#err", s).textContent = erroMsg);
    const v = cabe(todas(), { ...d, ignorarId: r?.id }, c, SEM_PRAZO);
    if (!v.ok && !(await confirmar("Não bate com as mesas", `${v.motivo} Salvar mesmo assim?`, { ok: "Salvar mesmo assim" }))) return;
    ev.currentTarget.disabled = true;
    const doc = { nome, telefone: tel, ...d, combo: $("#rC", s)?.value || "", obs: $("#rO", s).value.trim(), mesaNum: $("#rM", s).value.trim(), mesasNecessarias: mesasPara(d.pessoas, c), duracaoMin: c.duracaoMin };
    try {
      if (r) await store.salvar("reservas", r.id, doc);
      else await store.criar("reservas", { ...doc, status: "confirmada", origem: "equipe", criadoEm: Date.now(), confirmadoEm: Date.now(), confirmadoPor: usuario?.nome || "" });
      selecionarDiaReservas(d.data);
      fecharSheet(); toast(r ? "Reserva alterada ✓" : "Reserva salva ✓", "bom");
    } catch (e) { $("#err", s).textContent = e.message || String(e); ev.currentTarget.disabled = false; }
  };
}

// ---------------------------------------------------------------- aviso na tela (qualquer aba) enquanto houver reserva esperando
export function iniciarAvisoReservas(usuario, irParaReservas) {
  const el = document.createElement("div");
  el.className = "rs-pop"; el.hidden = true; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-live", "assertive");
  document.body.appendChild(el);
  const vistos = new Set();
  let adiadoAte = 0, trabalhando = false;
  const checar = () => {
    if (trabalhando) return; // está perguntando a mesa/motivo: não redesenha por cima
    const p = reservasPendentes().sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
    const novas = p.filter((r) => !vistos.has(r.id));
    novas.forEach((r) => vistos.add(r.id));
    if (!p.length) { el.hidden = true; return; }
    if (novas.length) { adiadoAte = 0; bip(5); }
    const c = cfgReservas(loja());
    const r = p[0];
    if (Date.now() < adiadoAte) { // adiada: fica só a faixa no rodapé, o pop-up volta depois
      el.className = "rs-pop faixa";
      el.innerHTML = `<button class="rs-faixa" data-rp="ver">🔔 ${p.length} reserva${p.length > 1 ? "s" : ""} aguardando aceite · <u>ver agora</u></button>`;
    } else {
      const v = cabe(todas(), { data: r.data, hora: r.hora, pessoas: r.pessoas, ignorarId: r.id }, c, SEM_PRAZO);
      el.className = "rs-pop";
      el.innerHTML = `<div class="rs-pop-caixa"><div class="rs-pop-topo">🔔 ${novas.length || p.length === 1 ? "Nova reserva" : "Reserva"} aguardando aceite${p.length > 1 ? ` <small>(+${p.length - 1} na fila)</small>` : ""}</div>
        <div class="rs-pop-corpo"><b class="rs-pop-quando">${esc(dataBonita(r.data))} às ${esc(r.hora)}</b>
          <div><b>${esc(r.nome)}</b> · ${r.pessoas} pessoa${r.pessoas > 1 ? "s" : ""}${r.combo ? ` · 🎉 ${esc(r.combo)}` : ""}</div>
          <small class="muted">${esc(r.telefone || "")} · ${ORIGEM[r.origem] || ""}</small>
          ${r.obs ? `<small class="obs">Obs: ${esc(r.obs)}</small>` : ""}
          ${v.ok ? `<small class="ok-txt">✓ Cabe nas mesas (${v.livres} livre${v.livres > 1 ? "s" : ""}, usa ${v.precisa})</small>` : `<small class="ruim-txt">⚠️ ${esc(v.motivo)}</small>`}</div>
        <div class="rs-pop-a"><button class="btn ok grande" data-rp="aceitar">Aceitar</button><button class="btn ghost grande" data-rp="recusar">Recusar</button></div>
        <div class="rs-pop-b"><button class="btn ghost sm" data-rp="ver">Ver na agenda</button><button class="btn ghost sm" data-rp="depois">Lembrar em 5 min</button></div></div>`;
    }
    el.hidden = false;
    $$("[data-rp]", el).forEach((b) => (b.onclick = async () => {
      if (trabalhando) return; trabalhando = true;
      el.hidden = true; // o pop-up fica por cima de tudo: some enquanto pergunta a mesa / o motivo
      try {
        const a = b.dataset.rp;
        if (a === "aceitar") await aceitarReserva(r, usuario);
        else if (a === "recusar") await recusarReserva(r, usuario);
        else if (a === "depois") adiadoAte = Date.now() + 5 * 60e3;
        else if (a === "ver") { adiadoAte = Date.now() + 5 * 60e3; selecionarDiaReservas(r.data); irParaReservas(); }
      } catch (e) { erro(e); }
      trabalhando = false; checar();
    }));
  };
  const parar = aoMudar(checar);
  const t = setInterval(() => { if (!el.isConnected) return; if (adiadoAte && Date.now() >= adiadoAte) { adiadoAte = 0; bip(3); } checar(); }, 15000);
  checar();
  return () => { parar(); clearInterval(t); el.remove(); };
}

// ---------------------------------------------------------------- Ajustes > Reservas
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export function cardReservasConfig(el) {
  const desenhar = () => {
    const c = cfgReservas(loja());
    el.innerHTML = `<b>📅 Reservas</b>
      <p class="muted pq">O atendente do WhatsApp e a aba Reservas usam estes números para não marcar uma reserva em cima da outra.</p>
      <div class="sum"><div><span>Situação</span><span>${c.ativo ? "Ligado" : "Desligado"}</span></div>
        <div><span>Mesas liberadas para reserva</span><span>${c.mesas} (${c.lugares} lugares cada)</span></div>
        <div><span>Horários</span><span>${c.inicio} às ${c.fim}, de ${c.passoMin} em ${c.passoMin} min</span></div>
        <div><span>Cada reserva segura a mesa por</span><span>${c.duracaoMin} min</span></div>
        <div><span>Sem reserva às</span><span>${(c.diasFechados || []).map((d) => DIAS[d]).join(", ") || "—"}</span></div></div>
      <div class="linha-btn wrap"><button class="btn pri" id="rcEd">Editar reservas</button></div>`;
    $("#rcEd", el).onclick = editar;
  };
  function editar() {
    const c = cfgReservas(loja());
    const s = abrirSheet(`${cabecalhoSheet("Ajustes das reservas", "Quantas mesas, horários e quanto tempo cada reserva fica")}<div class="sh-b">
      <label class="combo-meio"><input type="checkbox" id="cAt" ${c.ativo ? "checked" : ""}> Aceitar reservas (liga também para o atendente do WhatsApp)</label>
      <div class="opts dois"><div><label class="f" for="cMe">Mesas liberadas para reserva</label><input class="in" id="cMe" type="number" min="1" inputmode="numeric" value="${c.mesas}"></div>
        <div><label class="f" for="cLu">Lugares por mesa</label><input class="in" id="cLu" type="number" min="1" inputmode="numeric" value="${c.lugares}"></div></div>
      <div class="opts dois"><div><label class="f" for="cIn">Primeiro horário</label><input class="in" id="cIn" type="time" value="${c.inicio}"></div>
        <div><label class="f" for="cFi">Último horário</label><input class="in" id="cFi" type="time" value="${c.fim}"></div></div>
      <div class="opts dois"><div><label class="f" for="cPa">De quanto em quanto tempo (min)</label><select class="in" id="cPa">${[15, 30, 60].map((n) => `<option ${n === c.passoMin ? "selected" : ""}>${n}</option>`).join("")}</select></div>
        <div><label class="f" for="cDu">Cada reserva segura a mesa por (min)</label><input class="in" id="cDu" type="number" min="30" step="15" inputmode="numeric" value="${c.duracaoMin}"></div></div>
      <div class="opts dois"><div><label class="f" for="cAn">Para hoje, avisar com antecedência de (min)</label><input class="in" id="cAn" type="number" min="0" step="15" inputmode="numeric" value="${c.antecedenciaMin}"></div>
        <div><label class="f" for="cMx">Máximo de pessoas por reserva</label><input class="in" id="cMx" type="number" min="1" inputmode="numeric" value="${c.maxPessoas}"></div></div>
      <div class="grp">Dias sem reserva</div><div class="chips quebra">${DIAS.map((d, i) => `<button type="button" class="chip" data-dx="${i}" aria-pressed="${(c.diasFechados || []).includes(i)}">${d}</button>`).join("")}</div>
      <div class="err" id="err"></div><button class="btn ok cheio" id="cSalva">Salvar</button></div>`, { largo: true });
    $$("[data-dx]", s).forEach((b) => (b.onclick = () => b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true")));
    $("#cSalva", s).onclick = async (ev) => {
      const n = (id) => Math.max(0, parseInt($("#" + id, s).value, 10) || 0);
      const novo = { ativo: $("#cAt", s).checked, mesas: n("cMe"), lugares: n("cLu"), inicio: $("#cIn", s).value, fim: $("#cFi", s).value, passoMin: n("cPa"), duracaoMin: n("cDu"), antecedenciaMin: n("cAn"), maxPessoas: n("cMx"),
        diasFechados: $$("[data-dx]", s).filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => +b.dataset.dx) };
      if (!(novo.mesas >= 1 && novo.lugares >= 1 && novo.duracaoMin >= 30 && novo.maxPessoas >= 1)) return ($("#err", s).textContent = "Confira mesas, lugares, duração e máximo de pessoas.");
      if (!novo.inicio || !novo.fim || novo.fim < novo.inicio) return ($("#err", s).textContent = "O último horário precisa ser depois do primeiro.");
      ev.currentTarget.disabled = true;
      try { await store.salvar("config", "loja", { reservas: novo }); fecharSheet(); toast("Reservas salvas ✓", "bom"); desenhar(); } catch (e) { erro(e); ev.currentTarget.disabled = false; }
    };
  }
  desenhar();
}
