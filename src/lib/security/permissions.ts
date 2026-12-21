export type Perfil = "ADMIN" | "LIDER" | "TECNICO" | "CONSULTA";

export interface Permissoes {
  consultar_credenciais: boolean;
  revelar_credenciais: boolean;
  alterar_credenciais: boolean;
  excluir_credenciais: boolean;
  cadastrar_clientes: boolean;
  editar_clientes: boolean;
  inativar_clientes: boolean;
  excluir_clientes: boolean;
  gerenciar_modulos: boolean;
  gerenciar_usuarios: boolean;
  ver_acessos_equipe: boolean;
  exportar_relatorios: boolean;
  consultar_auditoria: boolean;
  realizar_importacoes: boolean;
}

export const PERMISSION_LABELS: Record<keyof Permissoes, string> = {
  consultar_credenciais: "Consultar acessos cadastrados",
  revelar_credenciais: "Revelar e copiar senhas protegidas",
  alterar_credenciais: "Cadastrar e editar acessos",
  excluir_credenciais: "Excluir acessos",
  cadastrar_clientes: "Cadastrar novos municípios/clientes",
  editar_clientes: "Editar clientes e status de módulos",
  inativar_clientes: "Inativar e reativar clientes",
  excluir_clientes: "Excluir clientes definitivamente",
  gerenciar_modulos: "Cadastrar e gerenciar módulos",
  gerenciar_usuarios: "Gerenciar usuários, perfis e permissões",
  ver_acessos_equipe: "Visualizar acessos e logins de outros membros da equipe",
  exportar_relatorios: "Exportar relatórios PDF e Excel",
  consultar_auditoria: "Consultar histórico de auditoria",
  realizar_importacoes: "Realizar importações administrativas",
};

export function defaultPermissionsForRole(perfil: Perfil): Permissoes {
  switch (perfil) {
    case "ADMIN":
      return {
        consultar_credenciais: true,
        revelar_credenciais: true,
        alterar_credenciais: true,
        excluir_credenciais: true,
        cadastrar_clientes: true,
        editar_clientes: true,
        inativar_clientes: true,
        excluir_clientes: true,
        gerenciar_modulos: true,
        gerenciar_usuarios: true,
        ver_acessos_equipe: true,
        exportar_relatorios: true,
        consultar_auditoria: true,
        realizar_importacoes: true,
      };
    case "LIDER":
      return {
        consultar_credenciais: true,
        revelar_credenciais: true,
        alterar_credenciais: true,
        excluir_credenciais: false,
        cadastrar_clientes: true,
        editar_clientes: true,
        inativar_clientes: true,
        excluir_clientes: false,
        gerenciar_modulos: true,
        gerenciar_usuarios: false,
        ver_acessos_equipe: false,
        exportar_relatorios: true,
        consultar_auditoria: true,
        realizar_importacoes: true,
      };
    case "TECNICO":
      return {
        consultar_credenciais: true,
        revelar_credenciais: true,
        alterar_credenciais: true,
        excluir_credenciais: false,
        cadastrar_clientes: true,
        editar_clientes: true,
        inativar_clientes: false,
        excluir_clientes: false,
        gerenciar_modulos: false,
        gerenciar_usuarios: false,
        ver_acessos_equipe: false,
        exportar_relatorios: true,
        consultar_auditoria: false,
        realizar_importacoes: false,
      };
    case "CONSULTA":
    default:
      return {
        consultar_credenciais: false,
        revelar_credenciais: false,
        alterar_credenciais: false,
        excluir_credenciais: false,
        cadastrar_clientes: false,
        editar_clientes: false,
        inativar_clientes: false,
        excluir_clientes: false,
        gerenciar_modulos: false,
        gerenciar_usuarios: false,
        ver_acessos_equipe: false,
        exportar_relatorios: true,
        consultar_auditoria: false,
        realizar_importacoes: false,
      };
  }
}

export function resolvePermissions(
  perfil: Perfil,
  customJson?: Partial<Permissoes> | string | null
): Permissoes {
  const base = defaultPermissionsForRole(perfil);
  if (!customJson) return base;
  try {
    const parsed =
      typeof customJson === "string"
        ? (JSON.parse(customJson) as Partial<Permissoes>)
        : customJson;
    return { ...base, ...parsed };
  } catch {
    return base;
  }
}

