// Consulta de pedidos de dias anteriores (só leitura): escolhe o dia, busca por nome/telefone/nº.
import { $, $$, esc, brl, hora, hoje, erro, abrirSheet, cabecalhoSheet } from "../ui.js";
import { itensValidos, totalPedido, diaOperacional } from "../regras.js";
import { store } from "../store.js";

const TIPO = { entrega: "🛵 Delivery", retirada: "🥡 Retirada", balcao: "🧾 Balcão", mesa: "🍽️ Mesa" };
const SIT = { novo: "Novo (não aceito)", preparo: "Em preparo", pronto: "Pronto", saiu: "Saiu para entrega", concluido: "Concluído", cancelado: "Cancelado", fechada: "Fechada", aberta: "Aberta", conta: "Pediu a conta" };
const sem = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const diaBr = (d) => d.split("-").reverse().join("/");
const SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const nomeDia = (d) => SEMANA[new Date(`${d}T12:00:00`).getDay()];
const cancelado = (p) => p.status === "cancelado" || p.status === "cancelada";
// Quanto foi vendido no dia: pedidos e valor por tipo (cancelados ficam de fora).
function resumoDia(lista) {
  const r = { entrega: { n: 0, v: 0 }, retirada: { n: 0, v: 0 }, balcao: { n: 0, v: 0 }, mesa: { n: 0, v: 0 } };
  let cancel = 0;
  for (const p of lista) {
    if (cancelado(p)) { cancel++; continue; }
    const x = r[p.tipo] || (r[p.tipo] = { n: 0, v: 0 });
    x.n++; x.v += totalPedido(p);
  }
  const todos = Object.values(r);
  return { ...r, cancel, n: todos.reduce((s, x) => s + x.n, 0), v: todos.reduce((s, x) => s + x.v, 0) };
}
const menosDias = (n) => { const [a, m, d] = diaOperacional().split("-").map(Number); return hoje(new Date(a, m - 1, d - n, 12).getTime()); };

function casa(p, q) {
  const c = p.cliente || {};
  const campos = [p.nome, c.nome, c.telefone, c.endereco, c.bairro, p.numero, `#${p.numero}`, p.mesa && `mesa ${p.mesa}`, p.garcom];
  const dig = q.replace(/\D/g, "");
  return campos.some((x) => x != null && sem(x).includes(q)) || (dig.length >= 4 && String(c.telefone || "").replace(/\D/g, "").includes(dig));
}

function cartao(p) {
  const c = p.cliente || {};
  const pg = p.pagamento || {};
  const canc = p.status === "cancelado" || p.status === "cancelada";
  return `<article class="pedido">
    <div class="pe-h"><b>#${esc(p.numero || "—")}</b><span class="pill ${p.tipo === "mesa" ? "" : p.tipo}">${TIPO[p.tipo] || esc(p.tipo)}</span><span class="muted">${hora(p.criadoEm)}</span></div>
    <b class="pe-nome">${esc(c.nome || p.nome || (p.tipo === "mesa" ? `Mesa ${p.mesa}` : ""))}</b>
    ${c.telefone ? `<small class="muted">📞 ${esc(c.telefone)}</small>` : ""}
    ${p.tipo === "entrega" && c.endereco ? `<small class="muted">${esc(c.endereco)}${c.bairro ? " · " + esc(c.bairro) : ""}</small>` : ""}
    <small class="muted">${esc(pg.forma || "")}${p.origem === "online" ? " · pelo app" : ""}${p.motoboy?.nome ? ` · motoboy ${esc(p.motoboy.nome)}` : ""}${p.garcom ? ` · ${esc(p.garcom)}` : ""}</small>
    <div class="pe-itens">${itensValidos(p).map((i) => `<div><span>${i.qtd}x ${esc(i.nome)}${i.det?.length ? `<small>${esc(i.det.join(" · "))}</small>` : ""}</span><span>${brl(i.unit * i.qtd)}</span></div>`).join("")}
      ${p.descontoCupom ? `<div><span>Cupom</span><span>- ${brl(p.descontoCupom)}</span></div>` : ""}
      ${p.taxaEntrega ? `<div><span>Taxa de entrega</span><span>${brl(p.taxaEntrega)}</span></div>` : ""}</div>
    ${p.obs ? `<small class="obs">Obs: ${esc(p.obs)}</small>` : ""}
    <div class="pe-t"><span>Total</span><b>${brl(totalPedido(p))}</b></div>
    <div class="pe-fim"><span class="pill ${canc ? "bad" : p.aberto ? "" : "ok"}">${SIT[p.status] || esc(p.status || "")}</span>${p.motivo && canc ? ` <small class="muted">${esc(p.motivo)}</small>` : ""}</div>
  </article>`;
}

export function pedidosAnteriores() {
  let dia = menosDias(1), lista = null, busca = "", mesas = false, carregando = false;
  const s = abrirSheet(`${cabecalhoSheet("Pedidos de dias anteriores", "Escolha o dia e busque pelo nome, telefone ou nº do pedido")}<div class="sh-b" id="pa"></div>`, { largo: true });

  async function carregar() {
    carregando = true; lista = null; desenhar();
    try { lista = (await store.consultar("pedidos", ["dia", "==", dia])).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0)); }
    catch (e) { erro("Não foi possível buscar os pedidos desse dia."); lista = []; }
    carregando = false; desenhar();
  }

  function desenhar() {
    const el = $("#pa", s);
    if (!el) return;
    const q = sem(busca.trim());
    const base = (lista || []).filter((p) => mesas || p.tipo !== "mesa");
    const achados = q ? base.filter((p) => casa(p, q)) : base;
    const rs = resumoDia(lista || []);
    const linha = (rot, x) => `<div><span>${rot}</span><span>${x.n} pedido${x.n === 1 ? "" : "s"} · <b>${brl(x.v)}</b></span></div>`;
    const rapido = (n, r) => `<button class="btn ${dia === menosDias(n) ? "pri" : "ghost"} sm" data-d="${n}">${r}</button>`;
    el.innerHTML = `<div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:8px">
        ${rapido(1, "Ontem")}${rapido(2, "Anteontem")}${rapido(7, "Há 7 dias")}${rapido(14, "Há 14 dias")}
        <input class="in" type="date" id="paDia" value="${dia}" max="${diaOperacional()}" style="max-width:180px" aria-label="Dia">
      </div>
      <input class="in" id="paBusca" type="search" placeholder="🔎 Nome, telefone ou nº do pedido" value="${esc(busca)}" aria-label="Buscar">
      <label style="display:flex; gap:6px; align-items:center; margin:8px 0"><input type="checkbox" id="paMesas" ${mesas ? "checked" : ""}> Mostrar mesas também</label>
      ${carregando ? `<p class="muted">Buscando os pedidos de ${diaBr(dia)}…</p>`
        : `<div class="card"><div class="card-h"><b>${esc(nomeDia(dia))}, ${diaBr(dia)}</b><b>${brl(rs.v)}</b></div>
            <div class="sum">${linha("🛵 Delivery", rs.entrega)}${linha("🥡 Retirada", rs.retirada)}${rs.balcao.n ? linha("🧾 Balcão", rs.balcao) : ""}${rs.mesa.n ? linha("🍽️ Mesas", rs.mesa) : ""}
              <div class="t"><span>Total vendido (${rs.n} pedido${rs.n === 1 ? "" : "s"})</span><span>${brl(rs.v)}</span></div></div>
            ${rs.cancel ? `<small class="muted">${rs.cancel} cancelado${rs.cancel === 1 ? "" : "s"} (não entram na conta)</small>` : ""}</div>
           <p class="muted">${q ? `<b>${achados.length}</b> ${achados.length === 1 ? "encontrado" : "encontrados"} na busca` : `Pedidos do dia:`}</p>
           ${achados.map(cartao).join("") || `<p class="vazio">${q ? "Nenhum pedido com essa busca nesse dia." : "Nenhum pedido nesse dia."}</p>`}`}`;
    $$("[data-d]", el).forEach((b) => (b.onclick = () => { dia = menosDias(+b.dataset.d); carregar(); }));
    $("#paDia", el).onchange = (e) => { if (e.target.value) { dia = e.target.value; carregar(); } };
    $("#paMesas", el).onchange = (e) => { mesas = e.target.checked; desenhar(); };
    $("#paBusca", el).oninput = (e) => {
      busca = e.target.value; desenhar();
      const i = $("#paBusca", s); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
    };
  }
  carregar();
}
