import { naoAutenticado, conflito } from '../domain/erros';
import { toPublicUser, type PublicUser } from '../domain/usuario';
import { auditoriaNula, type Auditoria, type ServicoSenha, type ServicoToken, type UserRepository, type FichaRepository } from './portas';
import type { FichaPaciente } from '../domain/paciente';
import type { GeradorId } from './portas';

export interface LoginInput {
  email: string;
  senha: string;
}

export interface RegisterInput {
  nome: string;
  email: string;
  senha: string;
  role: 'paciente' | 'profissional';
  // Data para pacientes
  data_nascimento?: string;
  telefone?: string;
}

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: PublicUser;
}

interface Dependencias {
  users: UserRepository;
  senhas: ServicoSenha;
  tokens: ServicoToken;
  fichas?: FichaRepository;
  gerarId: GeradorId,
  gerarSenhaProvisoria?: () => string,
  auditoria?: Auditoria,

}

/** Casos de uso de autenticação. Criptografia e JWT ficam atrás das portas. */
export class AuthService {
  private readonly auditoria: Auditoria;
  // Hash falso para gastar o mesmo tempo quando o e-mail não existe (evita enumeração por tempo).
  private readonly hashFalso: Promise<string>;

  constructor(private readonly deps: Dependencias) {
    this.auditoria = deps.auditoria ?? auditoriaNula;
    this.hashFalso = deps.senhas.hash('senha-inexistente');
  }

  async register({ nome, email, senha, role, data_nascimento, telefone }: RegisterInput): Promise<PublicUser> {
    if (await this.deps.users.findByEmail(email)) throw conflito('E-mail já cadastrado.');

    const id = this.deps.gerarId();
    const senhaHash = await this.deps.senhas.hash(senha);
    
    await this.deps.users.save({ 
      id, 
      nome, 
      email, 
      senhaHash, 
      role, 
      ativo: true 
    });

    if (role === 'paciente') {
      await this.deps.fichas?.salvar({
        id,
        nome,
        email,
        data_nascimento: data_nascimento ?? new Date().toISOString().split('T')[0],
        numero_prontuario: `PAC-${id.substring(0, 8).toUpperCase()}`,
        telefone,
        criado_em: new Date().toISOString(),
        criado_por: id, // Self-created for registration
      } as any);
    }

    this.auditoria.registrar('auth.register_sucesso', { usuario_id: id, role });
    return toPublicUser({ id, nome, email, role, ativo: true, senhaHash: '' });
  }

  async login({ email, senha }: LoginInput): Promise<LoginResult> {
    const user = await this.deps.users.findByEmail(email);
    const ok = await this.deps.senhas.verificar(senha, user ? user.senhaHash : await this.hashFalso);

    // Mesma mensagem para e-mail inexistente, senha errada ou usuário inativo.
    if (!user || !ok || !user.ativo) {
      this.auditoria.registrar('auth.login_falha', { usuario_id: user?.id ?? null });
      throw naoAutenticado('E-mail ou senha inválidos');
    }

    this.auditoria.registrar('auth.login_sucesso', { usuario_id: user.id, perfil: user.role });
    return {
      accessToken: this.deps.tokens.emitir({ sub: user.id, role: user.role }),
      tokenType: 'Bearer',
      expiresIn: this.deps.tokens.validadeSegundos,
      user: toPublicUser(user),
    };
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.deps.users.findById(userId);
    if (!user || !user.ativo) throw naoAutenticado();
    return toPublicUser(user);
  }
}
