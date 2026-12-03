// Quem abre o link pelo WhatsApp (ou Instagram/Facebook) pode cair no navegador interno do aplicativo.
// Ali a impressão não funciona e, em alguns celulares, a sessão não fica guardada para a próxima vez.
export const dentroDeAplicativo = /; wv\)|FBAN|FBAV|Instagram|WhatsApp|Line\//i.test(navigator.userAgent);

export const DICA_ABRIR_NO_NAVEGADOR =
  "Toque nos três pontinhos (⋮ ou ...) no canto da tela e escolha \"Abrir no navegador\" (Chrome ou Safari).";

// Endereço que a pessoa tentava abrir antes de entrar (link recebido pelo WhatsApp, por exemplo).
const CHAVE_DESTINO = "inclusao:depois-de-entrar";
export function guardarDestino(caminho: string) {
  try {
    if (caminho && caminho !== "/" && !caminho.startsWith("/entrar")) sessionStorage.setItem(CHAVE_DESTINO, caminho);
  } catch {
    /* sem armazenamento: depois de entrar, vai para a lista */
  }
}
export function tirarDestino(): string | null {
  try {
    const d = sessionStorage.getItem(CHAVE_DESTINO);
    sessionStorage.removeItem(CHAVE_DESTINO);
    return d && d.startsWith("/") && !d.startsWith("//") ? d : null;
  } catch {
    return null;
  }
}
