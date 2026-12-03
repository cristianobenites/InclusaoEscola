import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/Auth";
import { guardarDestino } from "@/lib/navegador";
import Layout from "@/components/Layout";
import Entrar from "@/pages/Entrar";
import Estudantes from "@/pages/Estudantes";
import Estudante from "@/pages/Estudante";
import Preencher from "@/pages/Preencher";
import Formularios from "@/pages/Formularios";
import Admin from "@/pages/Admin";
import Perfil from "@/pages/Perfil";
import Comparar from "@/pages/Comparar";

// Cada documento é uma tela nova: trocar de documento (ou ir do "novo" para o rascunho que já
// existia) não pode aproveitar o estado do documento anterior.
function PreencherDocumento() {
  const { pathname } = useLocation();
  return <Preencher key={pathname} />;
}

function Protegida({ children }: { children: JSX.Element }) {
  const { sessao, carregando } = useAuth();
  const local = useLocation();
  if (carregando) {
    return (
      <div className="min-h-screen grid place-items-center text-tinta-fraca text-sm">Carregando…</div>
    );
  }
  if (!sessao) {
    // link recebido (WhatsApp) sem estar conectado: depois de entrar, volta para ele
    guardarDestino(local.pathname + local.search);
    return <Navigate to="/entrar" replace />;
  }
  return children;
}

function SoAdmin({ children }: { children: JSX.Element }) {
  const { perfil, carregando, verComo } = useAuth();
  if (carregando || !perfil) return null;
  if (verComo) return <Navigate to="/estudantes" replace />;
  if (perfil.papel !== "superadmin" && perfil.papel !== "gestao") return <Navigate to="/estudantes" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/entrar" element={<Entrar />} />
      <Route
        path="/"
        element={
          <Protegida>
            <Layout />
          </Protegida>
        }
      >
        <Route index element={<Navigate to="/estudantes" replace />} />
        <Route path="estudantes" element={<Estudantes />} />
        <Route path="estudantes/:id" element={<Estudante />} />
        <Route path="estudantes/:id/preencher/:formularioId" element={<PreencherDocumento />} />
        <Route path="estudantes/:id/preencher/:formularioId/:respostaId" element={<PreencherDocumento />} />
        <Route path="estudantes/:id/comparar/:sinteseId/:respostaId" element={<Comparar />} />
        <Route path="formularios" element={<Formularios />} />
        <Route path="admin" element={<SoAdmin><Admin /></SoAdmin>} />
        <Route path="perfil" element={<Perfil />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
