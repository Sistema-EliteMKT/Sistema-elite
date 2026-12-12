// Conferência dos pedidos que chegam pelo cardápio online.
// O preço é calculado no celular do cliente, então alguém que entende de programação poderia mandar um pedido
// com preço alterado. Aqui o caixa (aparelho da loja) RECALCULA cada item com o cardápio verdadeiro, a taxa de
// entrega pela lista de bairros e o desconto pelo cupom cadastrado. Se algo não bater, o pedido fica "suspeito":
// não imprime sozinho e quem aceita vê o motivo e o preço certo.
import { D, loja, produto, cupomNoPrazo, baseDoCupom, itensValidos } from "./regras.js";
import { criar } from "./telas/item.js";

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const brl = (n) => `R$ ${r2(n).toFixed(2).replace(".", ",")}`;

// Preço que o item deveria ter pelo cardápio atual (ou o motivo de não dar para conferir).
function precoEsperado(i) {
  const p = produto(i.produtoId);
  if (!p) return { erro: `"${i.nome}" não existe no cardápio` };
  if (i.unitFixo) { // "leve junto" de uma promoção: preço especial cadastrado na promoção
    const ok = D.produtos.some((pr) => (pr.leveJunto || []).some((x) => x.id === i.produtoId && Math.abs(Number(x.preco) - Number(i.unit)) < 0.01));
    return ok ? { unit: r2(i.unit) } : { erro: `"${i.nome}" com preço de promoção que não existe` };
  }
  const e = i.escolhas || {};
  const segundo = e.segundo ? produto(e.segundo) : null;
  if (e.segundo && !segundo) return { erro: `segundo sabor de "${i.nome}" não existe` };
  const borda = e.borda ? (loja().bordas || []).find((b) => b.nome === e.borda) : null;
  if (e.borda && !borda) return { erro: `borda "${e.borda}" não existe` };
  const extras = (e.extras || []).map((x) => { const a = (loja().adicionais || []).find((a) => a.nome === x.nome); return a ? { ...a, qual: x.qual } : null; });
  if (extras.some((x) => !x)) return { erro: `adicional de "${i.nome}" não existe` };
  const r = criar(p, { tam: e.tam === "B" ? "B" : e.tam === "M" ? "M" : "G", segundo, borda, opcao: e.opcao || "", extras, qtd: i.qtd, escolhidos: e.escolhidos || [] });
  return { unit: r2(r.unit) };
}

// Confere um pedido online. Devolve { ok, motivos[], corrigido: { itens, taxaEntrega, descontoCupom } }.
export function conferirPedidoOnline(p) {
  const motivos = [];
  const itens = (p.itens || []).map((i) => {
    if (i.cancelado) return i;
    const q = Number(i.qtd);
    if (!Number.isInteger(q) || q < 1 || q > 50) motivos.push(`quantidade estranha em "${i.nome}" (${i.qtd})`);
    const esp = precoEsperado(i);
    if (esp.erro) { motivos.push(esp.erro); return i; }
    if (!(Number(i.unit) >= 0) || Math.abs(r2(i.unit) - esp.unit) > 0.009) {
      motivos.push(`"${i.nome}": pedido com ${brl(i.unit)}, no cardápio é ${brl(esp.unit)}`);
      return { ...i, unit: esp.unit };
    }
    return i;
  });
  // taxa de entrega: pela lista de bairros
  let taxaEntrega = r2(p.taxaEntrega);
  if (p.tipo === "entrega" && !p.taxaPendente) {
    const t = (loja().taxasEntrega || []).find((x) => x.nome === p.cliente?.bairro);
    if (!t) motivos.push(`bairro "${p.cliente?.bairro || "vazio"}" não está na lista de taxas`);
    else if (Math.abs(r2(t.taxa) - taxaEntrega) > 0.009) { motivos.push(`taxa de entrega ${brl(taxaEntrega)}, a certa é ${brl(t.taxa)}`); taxaEntrega = r2(t.taxa); }
  } else if (p.tipo !== "entrega" && taxaEntrega) { motivos.push(`taxa de entrega numa retirada (${brl(taxaEntrega)})`); taxaEntrega = 0; }
  // cupom: tem que existir, estar valendo e o desconto bater
  let descontoCupom = r2(p.descontoCupom);
  if (descontoCupom || p.cupom) {
    const c = (loja().cupons || []).find((x) => String(x.codigo || "").toUpperCase() === String(p.cupom?.codigo || "").toUpperCase());
    if (!c || !cupomNoPrazo(c)) { motivos.push(`cupom "${p.cupom?.codigo || "?"}" não existe ou não vale hoje`); descontoCupom = 0; }
    else {
      const certo = Math.round(baseDoCupom({ ...c, alvo: c.alvo }, itensValidos({ itens })) * Math.min(50, Number(c.pct) || 0)) / 100;
      if (Math.abs(certo - descontoCupom) > 0.009) { motivos.push(`desconto do cupom ${brl(descontoCupom)}, o certo é ${brl(certo)}`); descontoCupom = certo; }
    }
  }
  return { ok: !motivos.length, motivos, corrigido: { itens, taxaEntrega, descontoCupom } };
}

// Muitos pedidos online em pouco tempo (ou vários do mesmo telefone): pode ser alguém tentando encher a impressora.
export function excessoOnline(pedidosDoDia, agora = Date.now()) {
  const lim = Number(loja().limitePedidosOnline10min) || 30; // pico normal de sábado: ~15
  const recentes = pedidosDoDia.filter((p) => p.origem === "online" && agora - (p.criadoEm || 0) < 10 * 60e3);
  return recentes.length > lim;
}
export function mesmoTelefone(p, pedidosDoDia, agora = Date.now()) {
  const tel = String(p.cliente?.telefone || "").replace(/\D/g, "");
  if (tel.length < 10) return 0;
  return pedidosDoDia.filter((x) => x.origem === "online" && x.id !== p.id && String(x.cliente?.telefone || "").replace(/\D/g, "") === tel && agora - (x.criadoEm || 0) < 15 * 60e3).length;
}
