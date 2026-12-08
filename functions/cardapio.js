// Cardápio, horário, taxa de entrega e preço dos itens para o atendente do WhatsApp.
// Mesmas regras do cardápio online (js/regras.js, js/telas/item.js, js/horario.js), escritas para o servidor.
// O preço é SEMPRE calculado aqui, pelo cardápio do banco. A IA nunca decide preço.

const dinheiro = (v) => Math.round((Number(v) || 0) * 100) / 100;
export const brl = (v) => "R$ " + dinheiro(v).toFixed(2).replace(".", ",");
export const semAcento = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const p2 = (n) => String(n).padStart(2, "0");
export const hoje = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };

// ------------------------------------------------------------ dia e horário
export function diaOperacional(lj) {
  const d = lj.diaAberto, h = hoje();
  return d && d <= h && d >= hoje(Date.now() - 36 * 3600e3) ? d : h;
}

const DIAS_LONGO = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const minDe = (h) => { const [a, b] = String(h || "0:0").split(":"); return Number(a) * 60 + (Number(b) || 0); };
const janela = (tabela, dow) => { const h = tabela?.[dow]; return h && h.ativo !== false && h.de && h.ate ? { de: h.de, ate: h.ate } : null; };

export function statusOnline(lj, agora = new Date()) {
  const dia = hoje(agora.getTime());
  const agoraMin = agora.getHours() * 60 + agora.getMinutes();
  if (lj.aceitaOnline === false || lj.modoOnline === "fechado") return { aberto: false, texto: "Fechado no momento" };
  const ex = lj.excecaoHoje?.dia === dia ? lj.excecaoHoje : null;
  if (ex?.modo === "fechado") return { aberto: false, texto: "Fechado por hoje" };
  if (ex?.modo === "aberto") return { aberto: true, texto: "Aberto agora" };
  const tabela = lj.horarios || {};
  let jan = janela(tabela, agora.getDay());
  if (ex && (ex.de || ex.ate)) jan = { de: ex.de || jan?.de || "00:00", ate: ex.ate || jan?.ate || "23:59" };
  const ontem = janela(tabela, (agora.getDay() + 6) % 7);
  if (ontem && minDe(ontem.ate) <= minDe(ontem.de) && agoraMin < minDe(ontem.ate)) return { aberto: true, texto: `Aberto até ${ontem.ate}` };
  if (jan) {
    const a = minDe(jan.de), b = minDe(jan.ate);
    if (b <= a ? agoraMin >= a : agoraMin >= a && agoraMin < b) return { aberto: true, texto: `Aberto até ${jan.ate}` };
    if (agoraMin < a) return { aberto: false, texto: `Fechado, abre hoje às ${jan.de}` };
  }
  for (let i = 1; i <= 7; i++) {
    const j = janela(tabela, (agora.getDay() + i) % 7);
    if (j) return { aberto: false, texto: `Fechado, abre ${i === 1 ? "amanhã" : DIAS_LONGO[(agora.getDay() + i) % 7]} às ${j.de}` };
  }
  return { aberto: false, texto: "Fechado no momento" };
}

export function previsao(lj, tipo) {
  const a = Number(lj[tipo === "entrega" ? "tempoEntregaMin" : "tempoRetiradaMin"]), b = Number(lj[tipo === "entrega" ? "tempoEntregaMax" : "tempoRetiradaMax"]);
  if (!(a > 0) && !(b > 0)) return "";
  return a > 0 && b > a ? `${a} a ${b} min` : `${a || b} min`;
}

// ------------------------------------------------------------ o que vende no delivery
function promoValida(p, d = new Date()) {
  const r = p?.promo;
  if (!r) return true;
  if ((r.dias || []).length && !r.dias.includes(d.getDay())) return false;
  if (r.de && r.ate) {
    const agora = d.getHours() * 60 + d.getMinutes(), a = minDe(r.de), b = minDe(r.ate);
    if (a <= b ? agora < a || agora > b : agora < a && agora > b) return false;
  }
  const dia = hoje(d.getTime());
  if (r.inicio && dia < r.inicio) return false;
  if (r.fim && dia > r.fim) return false;
  return true;
}
const canalDe = (p) => p?.canal || (p?.semEntrega ? "mesa" : "todos");
// Combos com "leve junto" ficam de fora do WhatsApp (o cliente faz pelo cardápio online).
export const vendeDelivery = (p) => p.ativo !== false && !p.soPromo && !(p.leveJunto || []).length && promoValida(p) && (canalDe(p) === "todos" || canalDe(p) === "delivery");

// cardápio: { loja, categorias, produtos }
export function montarCardapio(loja, categorias, produtos) {
  const cats = new Map(categorias.map((c) => [c.id, c]));
  return { loja, cats, produtos, porId: new Map(produtos.map((p) => [p.id, p])) };
}
const grupoPizza = (cd, p) => cd.cats.get(p.cat)?.grupoPizza || "";
const itensDaEscolha = (cd, p) => {
  const e = p.escolha;
  if (!e?.n) return [];
  const dosCats = cd.produtos.filter((x) => (e.cats || []).includes(x.cat) && x.ativo !== false).map((x) => x.nome);
  return [...new Set([...(e.itens || []), ...dosCats])];
};

// Texto do cardápio que vai para a IA (com os códigos dos produtos).
export function textoCardapio(cd) {
  const lj = cd.loja;
  const vendidos = cd.produtos.filter(vendeDelivery);
  const cats = [...cd.cats.values()].sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));
  const meiaOk = !!lj.meiaPorcaoDelivery;
  const linhas = [];
  for (const c of cats) {
    const ps = vendidos.filter((p) => p.cat === c.id).sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));
    if (!ps.length) continue;
    linhas.push(`\n## ${c.nome}${c.nota ? ` (${c.nota})` : ""}`);
    for (const p of ps) {
      let preco;
      if (p.tipo === "pizza") preco = p.precoBroto ? `grande ${brl(p.preco)} | média ${brl(p.precoBroto)}` : `${brl(p.preco)} (só tamanho grande)`;
      else preco = brl(p.preco) + (meiaOk && Number(p.precoMeia) > 0 ? ` | meia porção ${brl(p.precoMeia)}` : "");
      const extra = [];
      if ((p.opcoes || []).length) extra.push(`escolher 1 opção: ${p.opcoes.join(" / ")}`);
      if (p.escolha?.n) extra.push(`${p.escolha.titulo || "escolher"} ${p.escolha.n} de: ${itensDaEscolha(cd, p).join(" / ")}`);
      linhas.push(`- [${p.id}] ${(c.prefixo || "") + p.nome}: ${preco}${p.desc ? ` · ${p.desc}` : ""}${extra.length ? ` · ${extra.join(" · ")}` : ""}`);
    }
  }
  const bordas = lj.bordas || [];
  if (bordas.length) linhas.push(`\n## Bordas (só pizzas salgadas)\n${bordas.map((b) => `- ${b.nome}: + ${brl(b.preco)}`).join("\n")}`);
  return linhas.join("\n").trim();
}

export function textoEntrega(lj) {
  const taxas = lj.taxasEntrega || [];
  return taxas.length ? taxas.map((t) => `- ${t.nome}: ${brl(t.taxa)}`).join("\n") : "Sem lista de bairros: taxa de entrega R$ 0,00.";
}

// ------------------------------------------------------------ preço de cada item
// entrada: { produto_id, qtd, tamanho: "grande"|"media", segundo_sabor_id, borda, opcao, escolhidos[], meia_porcao, obs }
function montarItem(cd, e) {
  const p = cd.porId.get(String(e.produto_id || ""));
  if (!p || !vendeDelivery(p)) throw new Error(`Produto "${e.produto_id}" não existe ou não está à venda para entrega.`);
  const cat = cd.cats.get(p.cat);
  const lj = cd.loja;
  const qtd = Math.round(Number(e.qtd) || 1);
  if (qtd < 1 || qtd > 50) throw new Error(`Quantidade inválida para ${p.nome}.`);
  const obs = String(e.obs || "").slice(0, 200);
  const setor = p.setor || cat?.setor || "cozinha";
  const extrasBase = { ...(p.semImpressao || cat?.semImpressao ? { semImpressao: true } : {}), ...(p.semServico || cat?.semServico ? { semServico: true } : {}) };

  if (p.tipo !== "pizza") {
    const meia = !!e.meia_porcao && !!lj.meiaPorcaoDelivery && Number(p.precoMeia) > 0;
    if (e.meia_porcao && !meia) throw new Error(`${p.nome} não tem meia porção para entrega.`);
    let opcao = "";
    if ((p.opcoes || []).length) {
      opcao = p.opcoes.find((o) => semAcento(o) === semAcento(e.opcao)) || "";
      if (!opcao) throw new Error(`${p.nome}: escolha uma opção entre ${p.opcoes.join(", ")}.`);
    }
    let escolhidos = [];
    if (p.escolha?.n) {
      const lista = itensDaEscolha(cd, p);
      escolhidos = (e.escolhidos || []).map((x) => lista.find((o) => semAcento(o) === semAcento(x))).filter(Boolean);
      if (escolhidos.length !== p.escolha.n) throw new Error(`${p.nome}: precisa escolher ${p.escolha.n} entre ${lista.join(", ")}.`);
    }
    const nomeBase = (cat?.prefixo || "") + p.nome;
    const nome = meia ? (/^porção\s/i.test(nomeBase) ? nomeBase.replace(/^porção\s/i, "Meia porção ") : `Meia ${nomeBase}`) : nomeBase;
    return {
      produtoId: p.id, setor, qtd, obs, ...extrasBase,
      nome: nome + (opcao ? ` (${opcao})` : ""), det: escolhidos.map((x) => `• ${x}`),
      unit: dinheiro(meia ? p.precoMeia : p.preco),
      escolhas: { tam: meia ? "M" : "G", segundo: null, borda: null, opcao, obs, qtd, escolhidos, extras: [] },
    };
  }

  // Pizza: tamanho grande (G) ou média (B, quando tem precoBroto). Meio a meio: vale o sabor mais caro.
  const tam = semAcento(e.tamanho).startsWith("med") ? "B" : "G";
  if (tam === "B" && !p.precoBroto) throw new Error(`A pizza ${p.nome} não tem tamanho média, só grande.`);
  let segundo = null;
  if (e.segundo_sabor_id) {
    segundo = cd.porId.get(String(e.segundo_sabor_id));
    if (!segundo || segundo.tipo !== "pizza" || !vendeDelivery(segundo) || grupoPizza(cd, segundo) !== grupoPizza(cd, p))
      throw new Error(`O segundo sabor "${e.segundo_sabor_id}" não combina com ${p.nome} (meio a meio só com sabores do mesmo tipo).`);
    if (segundo.id === p.id) segundo = null;
    else if (tam === "B" && !segundo.precoBroto) throw new Error(`A pizza ${segundo.nome} não tem tamanho média.`);
  }
  let borda = null;
  if (e.borda && !/^sem/i.test(String(e.borda))) {
    if (grupoPizza(cd, p) !== "salgada") throw new Error("Borda só para pizza salgada.");
    borda = (lj.bordas || []).find((b) => semAcento(b.nome) === semAcento(e.borda)) || (lj.bordas || []).find((b) => semAcento(b.nome).includes(semAcento(e.borda)));
    if (!borda) throw new Error(`Borda "${e.borda}" não existe. Bordas: ${(lj.bordas || []).map((b) => b.nome).join(", ") || "nenhuma"}.`);
  }
  const preco = (x) => (tam === "B" && x.precoBroto ? x.precoBroto : x.preco);
  const sabores = segundo ? [p, segundo] : [p];
  let unit = Math.max(...sabores.map((x) => Number(preco(x)) || 0));
  const det = segundo ? sabores.map((x) => `1/2 ${x.nome}`) : [];
  if (borda) { unit += Number(borda.preco) || 0; det.push(`Borda ${borda.nome}`); }
  const tamanho = p.precoBroto ? (tam === "B" ? " média" : " grande") : "";
  return {
    produtoId: p.id, setor, qtd, obs, ...extrasBase,
    nome: `Pizza${tamanho}${segundo ? " meio a meio" : " " + p.nome}`, det, unit: dinheiro(unit),
    escolhas: { tam, segundo: segundo?.id || null, borda: borda?.nome || null, opcao: "", obs, qtd, escolhidos: [], extras: [] },
  };
}

// Monta o pedido inteiro e confere tudo. Devolve { ok, erros[], itens, sub, taxa, total, resumo, ... }.
export function calcularPedido(cd, entrada) {
  const lj = cd.loja;
  const erros = [];
  const itens = [];
  for (const e of entrada.itens || []) {
    try { itens.push(montarItem(cd, e)); } catch (x) { erros.push(x.message); }
  }
  if (!(entrada.itens || []).length) erros.push("O pedido está sem itens.");
  if (itens.length > 60) erros.push("Pedido grande demais para o WhatsApp.");
  const tipo = entrada.tipo === "retirada" ? "retirada" : "entrega";
  let taxa = 0, bairro = "";
  if (tipo === "entrega") {
    const taxas = lj.taxasEntrega || [];
    const pedido = semAcento(entrada.bairro);
    if (taxas.length) {
      const t = taxas.find((x) => semAcento(x.nome) === pedido) || (pedido && taxas.find((x) => semAcento(x.nome).includes(pedido) || pedido.includes(semAcento(x.nome))));
      if (!t) erros.push(entrada.bairro ? `Não entregamos no bairro "${entrada.bairro}" (ou o nome não bate com a lista).` : "Falta o bairro.");
      else { taxa = Number(t.taxa) || 0; bairro = t.nome; }
    } else bairro = String(entrada.bairro || "");
  }
  const sub = dinheiro(itens.reduce((s, i) => s + i.unit * i.qtd, 0));
  const total = dinheiro(sub + taxa);
  const formas = lj.formasPagamento || ["Dinheiro", "Pix", "Crédito", "Débito"];
  if (entrada.pagamento && !formas.some((f) => semAcento(f) === semAcento(entrada.pagamento))) erros.push(`Forma de pagamento "${entrada.pagamento}" não aceita. Aceitamos: ${formas.join(", ")}.`);
  const resumo = [
    ...itens.map((i) => `${i.qtd}x ${i.nome}${i.det.length ? ` (${i.det.join(", ")})` : ""}${i.obs ? ` [obs: ${i.obs}]` : ""} = ${brl(i.unit * i.qtd)}`),
    `Subtotal: ${brl(sub)}`,
    ...(tipo === "entrega" ? [`Entrega${bairro ? ` (${bairro})` : ""}: ${brl(taxa)}`] : ["Retirada no balcão"]),
    `TOTAL: ${brl(total)}`,
  ].join("\n");
  return { ok: !erros.length, erros, itens, sub, taxa, total, tipo, bairro, resumo };
}
