/** Janela de confirmação para ações que mudam o documento (concluir, reabrir, começar outro). */
export default function Confirmacao({
  titulo, texto, confirmar, voltar, aoConfirmar, aoVoltar, aoFechar, destacarVoltar = false,
}: {
  titulo: string;
  texto: string;
  confirmar: string;
  voltar: string;
  aoConfirmar: () => void;
  aoVoltar: () => void;
  /** Fechar sem escolher (toque fora da janela ou "Cancelar"); se não vier, só os dois botões. */
  aoFechar?: () => void;
  /** O caminho recomendado é o "voltar": ele vira o botão azul. */
  destacarVoltar?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-tinta/40 p-4"
      role="alertdialog"
      aria-modal="true"
      onClick={aoFechar ? (e) => e.target === e.currentTarget && aoFechar() : undefined}
    >
      <div className="card max-w-sm w-full p-6">
        <h3 className="text-lg font-medium mb-2">{titulo}</h3>
        <p className="text-sm text-tinta-suave whitespace-pre-line">{texto}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {aoFechar && (
            <button className="btn-fantasma" onClick={aoFechar}>
              Cancelar
            </button>
          )}
          <button className={destacarVoltar ? "btn-primario" : "btn-secundario"} onClick={aoVoltar} autoFocus>
            {voltar}
          </button>
          <button className={destacarVoltar ? "btn-secundario" : "btn-primario"} onClick={aoConfirmar}>
            {confirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
