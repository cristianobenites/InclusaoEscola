import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { Perfil } from "@/lib/tipos";
import { definirVerComo, lerVerComo, type VisaoDe } from "@/lib/verComo";

interface Auth {
  sessao: Session | null;
  /** Perfil com que a tela se comporta: o da pessoa vista no modo "Ver como", senão o próprio. */
  perfil: Perfil | null;
  /** O perfil de quem está logado, sempre. */
  perfilReal: Perfil | null;
  verComo: VisaoDe | null;
  entrarVerComo: (v: VisaoDe) => void;
  sairVerComo: () => void;
  carregando: boolean;
  sair: () => Promise<void>;
  recarregarPerfil: () => Promise<void>;
}

const Ctx = createContext<Auth>({
  sessao: null,
  perfil: null,
  perfilReal: null,
  verComo: null,
  entrarVerComo: () => {},
  sairVerComo: () => {},
  carregando: true,
  sair: async () => {},
  recarregarPerfil: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [verComo, setVerComo] = useState<VisaoDe | null>(lerVerComo());
  const mudarVerComo = (v: VisaoDe | null) => {
    definirVerComo(v);
    setVerComo(v);
  };

  async function carregarPerfil(userId: string | undefined) {
    if (!userId) {
      setPerfil(null);
      return;
    }
    const { data } = await supabase.from("perfis").select("*").eq("id", userId).maybeSingle();
    setPerfil((data as Perfil) ?? null);
    // o modo Ver como é só da administração da plataforma
    if ((data as Perfil | null)?.papel !== "superadmin" && lerVerComo()) mudarVerComo(null);
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSessao(data.session);
      await carregarPerfil(data.session?.user.id);
      setCarregando(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, s) => {
      setSessao(s);
      // sem await aqui: o supabase-js trava se a callback chamar a API de forma síncrona
      setTimeout(() => carregarPerfil(s?.user.id), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <Ctx.Provider
      value={{
        sessao,
        perfil: verComo && perfil?.papel === "superadmin" ? verComo.perfil : perfil,
        perfilReal: perfil,
        verComo: perfil?.papel === "superadmin" ? verComo : null,
        entrarVerComo: (v) => mudarVerComo(v),
        sairVerComo: () => mudarVerComo(null),
        carregando,
        sair: async () => {
          mudarVerComo(null);
          await supabase.auth.signOut();
        },
        recarregarPerfil: () => carregarPerfil(sessao?.user.id),
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
