import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import clsx from "clsx";

/** Campo de senha com o botão "Mostrar": no celular, digitar sem ver a senha leva a muitos erros. */
export default function CampoSenha({
  valor, aoMudar, autoComplete, className,
}: {
  valor: string;
  aoMudar: (v: string) => void;
  autoComplete: "current-password" | "new-password";
  className?: string;
}) {
  const [ver, setVer] = useState(false);
  return (
    <div className={clsx("relative", className)}>
      <input
        className="campo pr-24"
        type={ver ? "text" : "password"}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      <button
        type="button"
        className="absolute inset-y-0 right-1 my-auto h-10 inline-flex items-center gap-1 rounded-full px-3 text-xs font-medium text-marca hover:bg-marca-fundo"
        onClick={() => setVer(!ver)}
        aria-pressed={ver}
      >
        {ver ? <EyeOff size={15} /> : <Eye size={15} />} {ver ? "Esconder" : "Mostrar"}
      </button>
    </div>
  );
}
