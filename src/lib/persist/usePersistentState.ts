import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { falhouSalvarNaNuvem, salvouNaNuvem } from "./avisoNuvem";
import { detectShapeMismatch, reportStorageIssue, previewOf, shapeOf } from "./storageDiagnostics";
import {
  confirmarEnvio,
  decidirPuxada,
  ficarEmDia,
  guardarCopiaDaNuvem,
  guardarJuncao,
  guardarMudancaDaqui,
  juntarComAConta,
  temNaoEnviado,
} from "./sincronia";
import { acompanharPedidos, type Pedidos } from "./pedidos";
import { juncaoDaChave } from "./juncoes";
import { limpezasFeitas } from "./clearLocalData";

type Snapshot = { data: unknown; updated_at: string } | null;

// Leitura agrupada: as telas abrem vários usePersistentState ao mesmo tempo.
// Em vez de um pedido ao banco por chave (e às vezes dois, pelo getSession e
// pelo onAuthStateChange), junta as chaves pedidas no mesmo instante numa
// consulta só e reaproveita a resposta por alguns segundos.
const FRESCO_MS = 3000;
const recentes = new Map<string, { at: number; p: Promise<Snapshot> }>();
let fila: {
  uid: string;
  keys: Map<string, (s: Snapshot) => void>;
  fail: Array<() => void>;
} | null = null;

function lerSnapshot(uid: string, key: string, forcar = false): Promise<Snapshot> {
  const id = `${uid}:${key}`;
  const r = recentes.get(id);
  if (!forcar && r && Date.now() - r.at < FRESCO_MS) return r.p;
  const p = new Promise<Snapshot>((resolve, reject) => {
    let lote = fila;
    if (!lote || lote.uid !== uid) {
      const atual: NonNullable<typeof fila> = { uid, keys: new Map(), fail: [] };
      lote = fila = atual;
      setTimeout(async () => {
        if (fila === atual) fila = null;
        const chaves = [...atual.keys.keys()];
        try {
          const { data, error } = await supabase
            .from("app_snapshots")
            .select("key, data, updated_at")
            .eq("user_id", uid)
            .in("key", chaves);
          if (error) throw error;
          const porChave = new Map((data ?? []).map((d) => [d.key as string, d]));
          for (const [k, done] of atual.keys) {
            const d = porChave.get(k);
            done(d ? { data: d.data, updated_at: d.updated_at as string } : null);
          }
        } catch {
          atual.fail.forEach((f) => f());
        }
      }, 25);
    }
    const prev = lote.keys.get(key);
    lote.keys.set(key, (snap) => {
      prev?.(snap);
      resolve(snap);
    });
    lote.fail.push(() => reject(new Error("snapshot_read_failed")));
  });
  recentes.set(id, { at: Date.now(), p });
  p.catch(() => recentes.delete(id));
  return p;
}

// Só a versão (updated_at) de cada chave, sem baixar os dados: serve para saber
// se a conta mudou. Agrupa as chaves pedidas no mesmo instante, como a leitura.
let filaDeVersoes: {
  uid: string;
  keys: Map<string, Array<(v: string | null) => void>>;
  fail: Array<() => void>;
} | null = null;

function lerVersao(uid: string, key: string): Promise<string | null> {
  return new Promise<string | null>((resolve, reject) => {
    let lote = filaDeVersoes;
    if (!lote || lote.uid !== uid) {
      const atual: NonNullable<typeof filaDeVersoes> = { uid, keys: new Map(), fail: [] };
      lote = filaDeVersoes = atual;
      setTimeout(async () => {
        if (filaDeVersoes === atual) filaDeVersoes = null;
        try {
          const { data, error } = await supabase
            .from("app_snapshots")
            .select("key, updated_at")
            .eq("user_id", uid)
            .in("key", [...atual.keys.keys()]);
          if (error) throw error;
          const porChave = new Map(
            (data ?? []).map((d) => [d.key as string, d.updated_at as string]),
          );
          for (const [k, prontos] of atual.keys)
            prontos.forEach((pronto) => pronto(porChave.get(k) ?? null));
        } catch {
          atual.fail.forEach((f) => f());
        }
      }, 25);
    }
    lote.keys.set(key, [...(lote.keys.get(key) ?? []), resolve]);
    lote.fail.push(() => reject(new Error("snapshot_read_failed")));
  });
}

// Um envio de cada vez por chave: o mais novo nunca chega à conta antes do mais antigo.
const emEnvio = new Map<string, Promise<void>>();

function naVez<R>(id: string, fazer: () => Promise<R>): Promise<R> {
  const vez = (emEnvio.get(id) ?? Promise.resolve()).then(fazer);
  const fim = vez.then(
    () => undefined,
    () => undefined,
  );
  emEnvio.set(id, fim);
  void fim.then(() => {
    if (emEnvio.get(id) === fim) emEnvio.delete(id);
  });
  return vez;
}

// Chaves que já reenviaram, nesta visita, o que tinha ficado sem subir para a conta.
const reenviados = new Set<string>();

/**
 * Local-first persistent state with optional cloud sync (Supabase).
 *
 * - Reads from localStorage right after hydration.
 * - Writes to localStorage on every real change (not when it only re-reads).
 * - When a user is authenticated, pulls the remote snapshot: the account's
 *   copy wins unless this device has a change not yet sent (see sincronia.ts),
 *   and pushes (debounced, one at a time per key) every change made here.
 * - Keys listed in juncoes.ts merge both sides when the device and the account
 *   changed without having synced (see juntar.ts).
 * - When user logs in later, runs the pull automatically.
 */
export function usePersistentState<T>(key: string, initial: T) {
  const lsKey = `aprof:${key}`;
  const [state, setState] = useState<T>(initial);
  const initialRef = useRef<T>(initial);
  const userIdRef = useRef<string | null>(null);
  const hydratedRef = useRef(false);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Identidade única desta instância do hook. Usada para que uma instância
  // não reaja ao próprio broadcast de gravação local (evita loop).
  const idRef = useRef(Math.random().toString(36).slice(2));
  // De onde veio o estado mais novo: daqui (a professora mexeu, pelo setter) ou
  // de fora (releitura do aparelho, outra instância da mesma chave, cópia da
  // conta). Só o que foi mudado aqui é guardado, anunciado e enviado para a
  // conta: quem originou a mudança já cuida disso.
  const pedidosRef = useRef<Pedidos<T> | null>(null);
  if (!pedidosRef.current) pedidosRef.current = acompanharPedidos(initial);
  const pedidos = pedidosRef.current;
  // Esta chave sabe juntar o aparelho com a conta quando os dois mudaram?
  const juntar = juncaoDaChave(key);
  // Quantas vezes o aparelho já tinha sido limpo quando esta conta entrou aqui.
  // Se depois foi limpo de novo, ela saiu da conta: o que ainda estava a
  // caminho (um envio, uma leitura da conta) não guarda mais nada no aparelho.
  const contaDesdeRef = useRef(limpezasFeitas());
  const aparelhoLimpo = useCallback(() => contaDesdeRef.current !== limpezasFeitas(), []);
  // Aplica um valor que veio de fora.
  const receber = useCallback(
    (valor: T) => {
      pedidos.receber(valor);
      setState(valor);
    },
    [pedidos],
  );

  // Restore from localStorage after hydration (client-only).
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    if (typeof window === "undefined") return;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(lsKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      const mismatch = detectShapeMismatch(parsed, initialRef.current);
      if (mismatch) {
        const prev = previewOf(parsed);
        reportStorageIssue({
          key,
          source: "localStorage",
          kind: mismatch.kind,
          expectedType: mismatch.expectedType,
          receivedType: mismatch.receivedType,
          message: `Valor incompatível em "${key}" — esperava ${mismatch.expectedType}, recebeu ${mismatch.receivedType}. Mantendo valor inicial.`,
          rawPreview: prev.text,
          rawSize: prev.size,
          expectedShape: shapeOf(initialRef.current),
          receivedShape: shapeOf(parsed),
        });
        return;
      }
      receber(parsed as T);
    } catch (err) {
      const prev = raw ? previewOf(raw) : undefined;
      reportStorageIssue({
        key,
        source: "localStorage",
        kind: "parse-error",
        expectedType:
          typeof initialRef.current === "object" && initialRef.current !== null
            ? Array.isArray(initialRef.current)
              ? "array"
              : "object"
            : typeof initialRef.current,
        receivedType: "string(corrupted)",
        message: `Falha ao parsear localStorage["${lsKey}"]: ${(err as Error)?.message ?? String(err)}`,
        rawPreview: prev?.text,
        rawSize: prev?.size,
        expectedShape: shapeOf(initialRef.current),
        receivedShape: "string(corrupted)",
      });
    }
  }, [lsKey, key, receber]);

  // Guarda no aparelho o que foi mudado aqui.
  // A mudança que acabou de acontecer precisa subir para a conta: "guardada"
  // (está no aparelho) ou "sem-lugar" (não coube no aparelho).
  const enviarRef = useRef<"guardada" | "sem-lugar" | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    enviarRef.current = null;
    // O que veio de fora (o valor inicial sintético do useState, a releitura
    // do aparelho, outra instância, a cópia da conta) já está guardado: não é
    // regravado, a hora da última mudança fica e nada sobe para a conta.
    // Antes, abrir o app já marcava "mudou agora", a cópia antiga do aparelho
    // parecia mais nova que a da conta e ia para a conta no lugar dela.
    if (!pedidos.guardar(state)) return;
    let gravou = false;
    let semLugar = false;
    try {
      gravou = guardarMudancaDaqui(
        window.localStorage,
        lsKey,
        JSON.stringify(state),
        Date.now(),
        userIdRef.current,
        !!juntar,
      );
    } catch {
      semLugar = true;
    }
    // Sem lugar para guardar no aparelho, a mudança sobe para a conta mesmo assim.
    enviarRef.current = gravou ? "guardada" : semLugar ? "sem-lugar" : null;
    if (!gravou) return;
    // Anuncia para as outras instâncias do MESMO key, na MESMA aba, que o
    // localStorage mudou. Sem isso, dois componentes que usam a mesma chave
    // (ex.: Planejamento M3/M4 e o editor de Atividades M1/M2) ficam com
    // cópias divergentes e um sobrescreve o outro.
    try {
      window.dispatchEvent(
        new CustomEvent("aprof:ls-write", { detail: { key, senderId: idRef.current } }),
      );
    } catch {
      /* ignore */
    }
  }, [state, lsKey, key, pedidos, juntar]);

  // Mantém todas as instâncias do mesmo key sincronizadas DENTRO da aba
  // (CustomEvent "aprof:ls-write") e ENTRE abas (evento nativo "storage").
  // Ao receber, re-lê o localStorage e aplica sem re-anunciar nem empurrar
  // ao remoto (veio de fora).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const applyFromRaw = (raw: string | null) => {
      if (raw == null) return;
      try {
        const parsed = JSON.parse(raw) as unknown;
        const mismatch = detectShapeMismatch(parsed, initialRef.current);
        if (mismatch) return;
        receber(parsed as T);
      } catch {
        /* ignore */
      }
    };
    const onLocalWrite = (ev: Event) => {
      const detail = (ev as CustomEvent<{ key?: string; senderId?: string }>).detail;
      if (!detail || detail.key !== key || detail.senderId === idRef.current) return;
      applyFromRaw(window.localStorage.getItem(lsKey));
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== lsKey) return;
      applyFromRaw(ev.newValue);
    };
    window.addEventListener("aprof:ls-write", onLocalWrite);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("aprof:ls-write", onLocalWrite);
      window.removeEventListener("storage", onStorage);
    };
  }, [key, lsKey, receber]);

  // Preenchido mais abaixo: o envio precisa dele e ele precisa do envio.
  const acertarRef = useRef<
    (uid: string, forcar: boolean, enviarDepois: boolean) => Promise<"feito" | "adiado" | "falhou">
  >(async () => "falhou");

  // `guardada`: a mudança está no aparelho (o normal). Se não coube, vai o
  // valor recebido, sem olhar o que o aparelho guarda.
  const pushRemote = useCallback(
    (uid: string, value: T, guardada = true) => {
      if (pushTimer.current) clearTimeout(pushTimer.current);
      pushTimer.current = setTimeout(() => {
        const id = `${uid}:${key}`;
        const enviar = async (): Promise<boolean> => {
          try {
            let texto = JSON.stringify(value);
            // O aparelho, enquanto ainda guarda o que foi gravado nele. Deixa de
            // guardar quando ela sai da conta (nesta aba ou em outra): daí em
            // diante este envio não lê nem grava mais nada no aparelho.
            const guardaAtual = (): Storage | null => {
              try {
                if (!guardada || aparelhoLimpo()) return null;
                return window.localStorage.getItem(lsKey) === null ? null : window.localStorage;
              } catch {
                return null; // sem armazenamento
              }
            };
            let guarda = guardaAtual();
            if (guarda && juntar) {
              // Chave que sabe juntar: antes de enviar, confere se a conta mudou
              // desde que este aparelho se acertou com ela (a aba pode ter ficado
              // aberta sem se atualizar, ou o aparelho estava sem internet). Se
              // mudou, junta os dois; o que for enviado é o resultado.
              const emDiaCom = guarda.getItem(lsKey + ":rev");
              const versao = await lerVersao(uid, key);
              const contaMudou = versao !== null && versao !== emDiaCom;
              guarda = guardaAtual();
              if (guarda && contaMudou) {
                const como = await acertarRef.current(uid, true, false);
                guarda = guardaAtual();
                if (guarda && como === "falhou") return false;
                // Ela mexeu de novo: essa mudança traz um envio novo, que confere outra vez.
                if (guarda && como === "adiado") return true;
              }
              // Ela saiu da conta no meio do caminho e a conta tinha mudado: não há
              // mais com o que juntar, e enviar assim apagaria o que veio do outro
              // aparelho. Sem mudança na conta, o valor recebido segue para ela.
              if (!guarda && contaMudou) return true;
            }
            // Vai o que está guardado agora: é o mais novo, mesmo que este envio
            // tenha sido marcado antes. Sem nada por enviar, a conta já tem tudo.
            const bruto = guarda?.getItem(lsKey) ?? null;
            if (guarda && bruto !== null) {
              if (!temNaoEnviado(guarda, lsKey, uid)) return true;
              texto = bruto;
            }
            const agora = new Date().toISOString();
            const { data, error } = await supabase
              .from("app_snapshots")
              .upsert([{ user_id: uid, key, data: JSON.parse(texto), updated_at: agora }], {
                onConflict: "user_id,key",
              })
              .select("updated_at");
            if (error) return false;
            // A conta aceitou: se nada mudou aqui desde o envio, o aparelho está em dia.
            const guardaDepois = guardaAtual();
            try {
              if (guardaDepois)
                confirmarEnvio(
                  guardaDepois,
                  lsKey,
                  texto,
                  (data?.[0]?.updated_at as string | undefined) ?? agora,
                  !!juntar,
                );
            } catch {
              /* sem armazenamento */
            }
            return true;
          } catch {
            return false;
          }
        };
        void naVez(id, async () => {
          if (await enviar()) {
            salvouNaNuvem(id);
            return;
          }
          falhouSalvarNaNuvem(id, () =>
            naVez(id, async () => {
              if (userIdRef.current !== uid) return true; // trocou de conta: não envia para a errada
              return enviar();
            }),
          );
        });
      }, 800);
    },
    [key, lsKey, juntar, aparelhoLimpo],
  );

  // Ficou algo neste aparelho sem subir para a conta (a página fechou antes do
  // envio, ou faltou internet): sobe agora, uma vez por visita.
  const reenviarOQueFicou = useCallback(
    (uid: string) => {
      const id = `${uid}:${key}`;
      if (reenviados.has(id) || !temNaoEnviado(window.localStorage, lsKey, uid)) return;
      reenviados.add(id);
      const bruto = window.localStorage.getItem(lsKey);
      if (bruto) pushRemote(uid, JSON.parse(bruto) as T);
    },
    [key, lsKey, pushRemote],
  );

  // Traz a cópia da conta e acerta este aparelho com ela (as regras estão em
  // sincronia.ts). Diz como terminou: "feito", "adiado" (a professora mexeu
  // enquanto a cópia vinha) ou "falhou" (sem internet). Com `enviarDepois`, o
  // que ficar por enviar já sai daqui com o envio marcado.
  const acertarComAConta = useCallback(
    async (
      uid: string,
      forcar: boolean,
      enviarDepois: boolean,
    ): Promise<"feito" | "adiado" | "falhou"> => {
      try {
        // Ela saiu da conta (o aparelho foi limpo): a cópia da conta não volta
        // a ser guardada aqui, mesmo que a leitura já estivesse a caminho.
        if (aparelhoLimpo()) return "falhou";
        const data = await lerSnapshot(uid, key, forcar);
        if (aparelhoLimpo()) return "falhou";
        if (!data) {
          if (enviarDepois) reenviarOQueFicou(uid);
          return "feito";
        }
        const mismatch = detectShapeMismatch(data.data, initialRef.current);
        if (mismatch) {
          const prev = previewOf(data.data);
          reportStorageIssue({
            key,
            source: "remote-snapshot",
            kind: mismatch.kind,
            expectedType: mismatch.expectedType,
            receivedType: mismatch.receivedType,
            message: `Snapshot remoto incompatível em "${key}" — esperava ${mismatch.expectedType}, recebeu ${mismatch.receivedType}. Mantendo valor local.`,
            rawPreview: prev.text,
            rawSize: prev.size,
            expectedShape: shapeOf(initialRef.current),
            receivedShape: shapeOf(data.data),
          });
          return "feito";
        }
        // A professora mexeu enquanto a cópia da conta vinha: a mudança dela
        // ainda vai ser guardada e enviada, então a cópia da conta não entra.
        if (pedidos.mudancaACaminho()) return "adiado";
        const guarda = window.localStorage;
        // As outras instâncias da mesma chave, nesta aba, releem o aparelho.
        const anunciar = () =>
          window.dispatchEvent(
            new CustomEvent("aprof:ls-write", { detail: { key, senderId: idRef.current } }),
          );
        let decisao = decidirPuxada(guarda, lsKey, data, uid, !!juntar);
        if (decisao === "juntar" && juntar) {
          try {
            // Os dois lados mudaram: fica o trabalho dos dois.
            const junto = juntarComAConta(guarda, lsKey, data, uid, juntar);
            if (detectShapeMismatch(junto, initialRef.current))
              throw new Error("juncao_incompativel");
            const antes = guarda.getItem(lsKey);
            const faltaEnviar = guardarJuncao(guarda, lsKey, data, junto, uid, Date.now());
            if (guarda.getItem(lsKey) !== antes) {
              receber(junto as T);
              anunciar();
            }
            if (faltaEnviar && enviarDepois) pushRemote(uid, junto as T);
            return "feito";
          } catch {
            // Não deu para juntar: vale a regra das chaves que não sabem juntar.
            decisao = decidirPuxada(guarda, lsKey, data, uid);
          }
        }
        if (decisao === "aplicar") {
          guardarCopiaDaNuvem(guarda, lsKey, data, Date.now());
          receber(data.data as T);
          anunciar();
        } else if (decisao === "em-dia") {
          ficarEmDia(guarda, lsKey, data.updated_at);
        } else if (enviarDepois) {
          reenviarOQueFicou(uid);
        }
        return "feito";
      } catch {
        return "falhou";
      }
    },
    [key, lsKey, juntar, reenviarOQueFicou, pushRemote, pedidos, receber, aparelhoLimpo],
  );
  useEffect(() => {
    acertarRef.current = acertarComAConta;
  }, [acertarComAConta]);

  const pullRemote = useCallback(
    async (uid: string, forcar = false) => {
      try {
        return await acertarComAConta(uid, forcar, true);
      } finally {
        hydratedRef.current = true;
      }
    },
    [acertarComAConta],
  );

  // Subscribe to auth: hydrate remote on login, push on changes.
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const uid = data.session?.user?.id ?? null;
      userIdRef.current = uid;
      if (uid) pullRemote(uid);
      else hydratedRef.current = true;
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      const uid = s?.user?.id ?? null;
      const prev = userIdRef.current;
      userIdRef.current = uid;
      if (uid && uid !== prev) {
        hydratedRef.current = false;
        contaDesdeRef.current = limpezasFeitas();
        pullRemote(uid);
      }
    });
    // Realtime: re-pull this key when another device updates app_snapshots.
    const onSnapChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ key?: string }>).detail;
      if (!detail || detail.key !== key) return;
      const uid = userIdRef.current;
      if (!uid) return;
      hydratedRef.current = false;
      void pullRemote(uid, true);
    };
    // Ao voltar para a aba ou para a janela, ou quando a internet volta,
    // confere se a conta mudou enquanto este aparelho não ouvia (aba em segundo
    // plano, celular bloqueado). Só baixa os dados se a versão da conta for outra.
    let versaoVista: string | null = null;
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      const uid = userIdRef.current;
      if (!uid) return;
      lerVersao(uid, key)
        .then(async (versao) => {
          if (!mounted || userIdRef.current !== uid) return;
          if (versao === null || versao === window.localStorage.getItem(lsKey + ":rev")) {
            // A conta está como este aparelho a deixou. Se ficou algo aqui por
            // enviar (o app foi aberto sem internet), sobe agora.
            reenviarOQueFicou(uid);
            return;
          }
          if (versao === versaoVista || (await pullRemote(uid, true)) !== "feito") return;
          versaoVista = versao;
        })
        .catch(() => {
          /* sem internet: tenta na próxima volta */
        });
    };
    if (typeof window !== "undefined") {
      window.addEventListener("aprof:snapshot-changed", onSnapChange);
      window.addEventListener("online", aoVoltar);
      window.addEventListener("focus", aoVoltar);
      document.addEventListener("visibilitychange", aoVoltar);
    }
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
      if (typeof window !== "undefined") {
        window.removeEventListener("aprof:snapshot-changed", onSnapChange);
        window.removeEventListener("online", aoVoltar);
        window.removeEventListener("focus", aoVoltar);
        document.removeEventListener("visibilitychange", aoVoltar);
      }
    };
  }, [pullRemote, reenviarOQueFicou, key, lsKey]);

  // Sobe para a conta só o que foi mudado por aqui (usuário/app, pelo setter)
  // e já foi guardado no aparelho — nunca o valor inicial sintético do
  // useState, nem o que veio da conta ou de outra instância. Antes da
  // hidratação remota, igualmente envia, evitando perda quando o usuário
  // salva rápido.
  useEffect(() => {
    const como = enviarRef.current;
    if (!como) return;
    enviarRef.current = null;
    const uid = userIdRef.current;
    // Sem conta ainda: fica anotado no aparelho e sobe quando a conta carregar.
    if (!uid) return;
    pushRemote(uid, state, como === "guardada");
  }, [state, pushRemote]);

  // Wrapper de setState que anota que a mudança foi feita aqui. Mesma assinatura de useState.
  const setStateTouch: typeof setState = useCallback(
    (value) => {
      setState(pedidos.mexer(value));
    },
    [pedidos],
  );

  return [state, setStateTouch] as const;
}
