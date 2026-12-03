import { Link } from "react-router-dom";
import { Lock, WifiOff } from "lucide-react";

/**
 * Link que não abre (recebido pelo WhatsApp, por exemplo): o registro foi apagado, a pessoa não
 * acompanha o estudante, ou caiu a internet. Explica o que fazer em vez de mostrar tela vazia.
 */
export default function SemAcesso({ oque, semInternet, voltarPara }: { oque: "estudante" | "documento"; semInternet?: boolean; voltarPara?: string }) {
  return (
    <div className="card max-w-xl mx-auto p-6 sm:p-8 text-center">
      <span className="mx-auto grid place-items-center w-12 h-12 rounded-2xl bg-sol-fundo text-sol mb-4">
        {semInternet ? <WifiOff size={22} /> : <Lock size={22} />}
      </span>
      {semInternet ? (
        <>
          <h1 className="text-xl">Sem conexão</h1>
          <p className="mt-2 text-sm text-tinta-suave">Não foi possível abrir agora. Confira a internet e tente de novo.</p>
          <button className="btn-primario mt-5" onClick={() => window.location.reload()}>Tentar de novo</button>
        </>
      ) : (
        <>
          <h1 className="text-xl">Não foi possível abrir este {oque}</h1>
          <p className="mt-2 text-sm text-tinta-suave">
            {oque === "documento" ? "O documento pode ter sido apagado, ou" : "O cadastro pode ter sido apagado, ou"} você não acompanha
            este estudante. Se recebeu o link de uma colega, peça a ela ou à coordenação para incluir você em
            "Quem acompanha este estudante".
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {voltarPara && <Link to={voltarPara} className="btn-secundario">Abrir o estudante</Link>}
            <Link to="/estudantes" className="btn-primario">Ver meus estudantes</Link>
          </div>
        </>
      )}
    </div>
  );
}
