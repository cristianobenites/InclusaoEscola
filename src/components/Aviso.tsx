// Aviso central com OK (regra do projeto: erro nunca em toast no canto).
interface Props {
  titulo?: string;
  mensagem: string | null;
  aoFechar: () => void;
}

export default function Aviso({ titulo = "Atenção", mensagem, aoFechar }: Props) {
  if (!mensagem) return null;
  return (
    <div className="janela-fundo" role="alertdialog" aria-modal="true">
      <div className="card m-auto max-w-sm w-full p-6">
        <h3 className="text-lg font-medium mb-2">{titulo}</h3>
        <p className="text-sm text-tinta-suave whitespace-pre-line">{mensagem}</p>
        <div className="mt-5 flex justify-end">
          <button className="btn-primario" onClick={aoFechar} autoFocus>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
