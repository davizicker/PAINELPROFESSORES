// Camada de dados: usa o Supabase quando configurado; senão, modo demonstração (localStorage).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const MODO_DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;

const COLUNAS = "id,codigo,escola,regional,turno,carga,observacao,ocupada,ocupada_em,criada_em";

let sb = null;
if (!MODO_DEMO) {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// ---------------- modo demonstração ----------------
const KEY = "painel-vagas-demo";
const KEY_OCUP = "painel-vagas-demo-ocupantes";
const canal = "BroadcastChannel" in window ? new BroadcastChannel(KEY) : null;

function demoLer() {
  let v = JSON.parse(localStorage.getItem(KEY) || "null");
  if (!v) v = demoGerar();
  return v;
}
// Dados de exemplo: 9 regionais com quantidades diferentes e algumas vagas já escolhidas.
function demoGerar() {
  const regionais = [["Barreiro", 9], ["Centro-Sul", 6], ["Leste", 8], ["Nordeste", 10], ["Noroeste", 7],
    ["Norte", 9], ["Oeste", 8], ["Pampulha", 6], ["Venda Nova", 11]];
  const turnos = ["Manhã", "Tarde", "Manhã", "Tarde", "Integral"];
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const v = []; let id = 1; const agora = Date.now();
  regionais.forEach(([regional, n], r) => {
    for (let i = 0; i < n; i++) {
      const ocupada = rnd() < 0.28;
      v.push({ id, codigo: `${String(r + 1).padStart(2, "0")}${String(i + 1).padStart(2, "0")}`,
        escola: `Escola Municipal Exemplo ${r + 1}.${Math.floor(i / 2) + 1}`, regional,
        turno: turnos[Math.floor(rnd() * turnos.length)], carga: rnd() < 0.7 ? "20h" : "30h",
        observacao: rnd() < 0.12 ? "Estudante com TEA, 1º ano" : "",
        ocupada, ocupada_em: ocupada ? new Date(agora - rnd() * 3.6e6).toISOString() : null,
        criada_em: new Date(agora - 8.64e7).toISOString() });
      id++;
    }
  });
  localStorage.setItem(KEY, JSON.stringify(v));
  return v;
}
function demoSalvar(v) {
  localStorage.setItem(KEY, JSON.stringify(v));
  canal?.postMessage("mudou");
  window.dispatchEvent(new Event("vagas-demo"));
}
const ocupLer = () => JSON.parse(localStorage.getItem(KEY_OCUP) || "{}");
const ocupSalvar = (o) => localStorage.setItem(KEY_OCUP, JSON.stringify(o));

// ---------------- API usada pelas páginas ----------------
export async function listarVagas() {
  if (MODO_DEMO) return demoLer();
  const { data, error } = await sb.from("vagas").select(COLUNAS)
    .order("regional").order("escola").order("turno");
  if (error) throw error;
  return data;
}

// Chama `aoMudar` sempre que algo mudar (tempo real + verificação a cada 30 s).
export function observar(aoMudar) {
  const timer = setInterval(aoMudar, 30000);
  if (MODO_DEMO) {
    canal?.addEventListener("message", aoMudar);
    window.addEventListener("storage", aoMudar);
    window.addEventListener("vagas-demo", aoMudar);
    return () => clearInterval(timer);
  }
  const ch = sb.channel("vagas-painel")
    .on("postgres_changes", { event: "*", schema: "public", table: "vagas" }, () => aoMudar())
    .subscribe();
  return () => { clearInterval(timer); sb.removeChannel(ch); };
}

export async function criarVagas(lista) {
  const limpa = lista.map(({ codigo, escola, regional, turno, carga, observacao }) =>
    ({ codigo: codigo || null, escola, regional: regional || null, turno: turno || null,
       carga: carga || null, observacao: observacao || null }));
  if (MODO_DEMO) {
    const v = demoLer(); let id = Math.max(0, ...v.map((x) => x.id)) + 1;
    for (const x of limpa) v.push({ ...x, id: id++, ocupada: false, ocupada_em: null, criada_em: new Date().toISOString() });
    return demoSalvar(v);
  }
  const { error } = await sb.from("vagas").insert(limpa);
  if (error) throw error;
}

export async function darBaixa(id, nome) {
  const agora = new Date().toISOString();
  if (MODO_DEMO) {
    const v = demoLer(); const x = v.find((y) => y.id === id);
    if (x) { x.ocupada = true; x.ocupada_em = agora; }
    const o = ocupLer(); if (nome) o[id] = nome; else delete o[id]; ocupSalvar(o);
    return demoSalvar(v);
  }
  const { data, error } = await sb.from("vagas").update({ ocupada: true, ocupada_em: agora })
    .eq("id", id).eq("ocupada", false).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("Esta vaga já estava escolhida, ou seu usuário não tem permissão de administrador.");
  if (nome) {
    const { error: e2 } = await sb.from("ocupantes").upsert({ vaga_id: id, nome });
    if (e2) throw e2;
  }
}

export async function desfazerBaixa(id) {
  if (MODO_DEMO) {
    const v = demoLer(); const x = v.find((y) => y.id === id);
    if (x) { x.ocupada = false; x.ocupada_em = null; }
    const o = ocupLer(); delete o[id]; ocupSalvar(o);
    return demoSalvar(v);
  }
  const { error } = await sb.from("vagas").update({ ocupada: false, ocupada_em: null }).eq("id", id);
  if (error) throw error;
  await sb.from("ocupantes").delete().eq("vaga_id", id);
}

export async function atualizarVaga(id, c) {
  const campos = { codigo: c.codigo || null, escola: c.escola, regional: c.regional || null,
    turno: c.turno || null, carga: c.carga || null, observacao: c.observacao || null };
  if (MODO_DEMO) {
    const v = demoLer(); const x = v.find((y) => y.id === id);
    if (x) Object.assign(x, campos);
    return demoSalvar(v);
  }
  const { error } = await sb.from("vagas").update(campos).eq("id", id);
  if (error) throw error;
}

export async function excluirVaga(id) {
  if (MODO_DEMO) {
    const o = ocupLer(); delete o[id]; ocupSalvar(o);
    return demoSalvar(demoLer().filter((x) => x.id !== id));
  }
  const { error } = await sb.from("vagas").delete().eq("id", id);
  if (error) throw error;
}

export async function listarOcupantes() {
  if (MODO_DEMO) return ocupLer();
  const { data, error } = await sb.from("ocupantes").select("vaga_id,nome");
  if (error) throw error;
  return Object.fromEntries(data.map((r) => [r.vaga_id, r.nome]));
}

export async function restaurarDemo() {
  localStorage.removeItem(KEY); localStorage.removeItem(KEY_OCUP);
  demoSalvar(demoGerar());
}

// ---------------- login do administrador ----------------
export async function usuarioAtual() {
  if (MODO_DEMO) return { email: "demonstração" };
  const { data } = await sb.auth.getSession();
  return data.session?.user ?? null;
}
export async function entrar(email, senha) {
  const { error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) throw error;
}
export async function sair() { if (!MODO_DEMO) await sb.auth.signOut(); }
