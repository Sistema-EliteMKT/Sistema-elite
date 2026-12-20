// Regras das reservas (sem tela, sem banco). ESTE ARQUIVO É IGUAL em js/reservas.js (site) e functions/reservas.js (atendente):
// se mudar um, copie para o outro (o teste confere se são idênticos).
//
// Como conta: cada reserva ocupa N mesas (pessoas ÷ lugares por mesa, arredondado para cima) durante a duração da reserva.
// Em nenhum momento o total de mesas ocupadas pode passar das mesas liberadas para reserva. Pendente e confirmada seguram mesa.

export const RESERVA_PADRAO = {
  ativo: true,
  mesas: 20,          // mesas liberadas para reserva (o resto fica para quem chega sem reservar)
  lugares: 4,         // lugares por mesa (mesas se juntam para grupos)
  inicio: "18:30", fim: "22:00", passoMin: 30, // primeiro e último horário que dá para reservar, de quanto em quanto tempo
  antecedenciaMin: 60, // para hoje: pelo menos 1 h de antecedência
  maxPessoas: 40,
  diasFechados: [],   // dias da semana sem reserva (0 = domingo … 6 = sábado)
};
// Reserva é só por horário: cada uma segura a mesa só no horário marcado (duração = intervalo entre os horários).
export const cfgReservas = (lj) => { const c = { ...RESERVA_PADRAO, ...(lj?.reservas || {}) }; return { ...c, duracaoMin: Number(c.passoMin) || 30 }; };

const min = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + (m || 0); };
export const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const SEGURA = (r) => r.status === "pendente" || r.status === "confirmada";
export const mesasPara = (pessoas, c) => Math.max(1, Math.ceil((Number(pessoas) || 1) / (Number(c.lugares) || 4)));
export const diaSemana = (data) => new Date(`${data}T12:00:00Z`).getUTCDay();
export const dataValida = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(new Date(`${d}T12:00:00Z`).getTime()) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;
export const horaValida = (h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);

// "Agora" no horário de Brasília (o servidor do atendente roda em UTC).
export function agoraBR(t = Date.now()) {
  const s = new Date(t).toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo", hour12: false }); // 2026-12-15 14:30:00
  return { dia: s.slice(0, 10), min: min(s.slice(11, 16)) };
}

// Mesas ocupadas pelas outras reservas em cada instante entre ini e fim; devolve o pico.
export function picoOcupado(reservas, data, ini, fim, c, ignorarId) {
  const outras = reservas.filter((r) => r.data === data && SEGURA(r) && r.id !== ignorarId).map((r) => {
    const a = min(r.hora), b = a + c.duracaoMin;
    return { a, b, n: Number(r.mesasNecessarias) || mesasPara(r.pessoas, c) };
  }).filter((r) => r.a < fim && ini < r.b);
  // O pico só muda quando alguma reserva começa: confere o início e cada começo dentro da janela.
  const pontos = [ini, ...outras.map((r) => r.a).filter((a) => a > ini && a < fim)];
  return Math.max(0, ...pontos.map((t) => outras.filter((r) => r.a <= t && t < r.b).reduce((s, r) => s + r.n, 0)));
}

// Dá para reservar? { ok, motivo, livres, precisa }
export function cabe(reservas, { data, hora, pessoas, ignorarId }, c, agora = agoraBR()) {
  const precisa = mesasPara(pessoas, c);
  const no = (motivo) => ({ ok: false, motivo, livres: 0, precisa });
  if (!c.ativo) return no("As reservas estão desligadas no momento.");
  if (!dataValida(data) || !horaValida(hora)) return no("Data ou horário inválido.");
  if (!(pessoas >= 1)) return no("Informe o número de pessoas.");
  if (pessoas > c.maxPessoas) return no(`Para grupos acima de ${c.maxPessoas} pessoas, a equipe combina por telefone.`);
  if (precisa > c.mesas) return no("Esse grupo é maior do que a casa reserva. A equipe combina por telefone.");
  if ((c.diasFechados || []).includes(diaSemana(data))) return no("Não recebemos reservas nesse dia da semana.");
  if (data < agora.dia) return no("Essa data já passou.");
  if (data === agora.dia && min(hora) < agora.min + c.antecedenciaMin) return no(`Para hoje, a reserva precisa ser feita com pelo menos ${c.antecedenciaMin >= 60 ? Math.round(c.antecedenciaMin / 60) + " h" : c.antecedenciaMin + " min"} de antecedência.`);
  if (min(hora) < min(c.inicio) || min(hora) > min(c.fim)) return no(`Reservas só entre ${c.inicio} e ${c.fim}.`);
  const ini = min(hora), pico = picoOcupado(reservas, data, ini, ini + c.duracaoMin, c, ignorarId);
  const livres = c.mesas - pico;
  if (precisa > livres) return { ok: false, motivo: livres > 0 ? `Só restam ${livres} mesa${livres > 1 ? "s" : ""} nesse horário e o grupo precisa de ${precisa}.` : "Nesse horário já está lotado.", livres, precisa };
  return { ok: true, motivo: "", livres, precisa };
}

// Todos os horários do dia com a situação de cada um (para o calendário e para o atendente).
export function horariosDoDia(reservas, { data, pessoas, ignorarId }, c, agora = agoraBR()) {
  const lista = [];
  for (let t = min(c.inicio); t <= min(c.fim); t += c.passoMin) lista.push(hhmm(t));
  return lista.map((hora) => ({ hora, ...cabe(reservas, { data, hora, pessoas: pessoas || 2, ignorarId }, c, agora) }));
}

// Resumo do dia: reservas, pessoas e o pico de mesas.
export function resumoDoDia(reservas, data, c) {
  const rs = reservas.filter((r) => r.data === data && SEGURA(r));
  const pessoas = rs.reduce((s, r) => s + (Number(r.pessoas) || 0), 0);
  let pico = 0;
  for (const r of rs) pico = Math.max(pico, picoOcupado(rs, data, min(r.hora), min(r.hora) + 1, c) );
  return { reservas: rs.length, pendentes: rs.filter((r) => r.status === "pendente").length, pessoas, pico };
}

export const DIAS_CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const DIAS_LONGO = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const dataBonita = (data) => { const [a, m, d] = data.split("-").map(Number); return `${DIAS_LONGO[diaSemana(data)]}, ${d} de ${MESES[m - 1]}`; };
