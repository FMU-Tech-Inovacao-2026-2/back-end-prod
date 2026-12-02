import { Pool } from 'pg';
import type { 
  UserRepository, 
  FichaRepository, 
  AltaRepository 
} from '../../application/portas';
import type { User } from '../../domain/usuario';
import type { FichaPaciente, SumarioPaciente } from '../../domain/paciente';
import type { 
  ExtracaoAlta, 
  PlanoAlta, 
  SumarioCatalogo 
} from '../../domain/alta';

export class PostgresRepository implements UserRepository, FichaRepository, AltaRepository {
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  // --- UserRepository ---

  async findByEmail(email: string): Promise<User | null> {
    const res = await this.pool.query(
      'SELECT id, nome as "full_name", email, role, ativo FROM public.profiles p JOIN auth.users u ON p.id = u.id WHERE u.email = $1',
      [email]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return {
      id: row.id,
      nome: row.full_name,
      email: row.email,
      role: row.role,
      ativo: row.ativo,
      senhaHash: '',
    };
  }

  async findById(id: string): Promise<User | null> {
    const res = await this.pool.query(
      'SELECT p.id, p.full_name as nome, p.email, p.user_type as role, u.ativo FROM public.profiles p JOIN auth.users u ON p.id = u.id WHERE p.id = $1',
      [id]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return {
      id: row.id,
      nome: row.nome,
      email: row.email,
      role: row.role,
      ativo: row.ativo,
      senhaHash: '',
    };
  }

  async listPatients(): Promise<User[]> {
    const res = await this.pool.query(
      'SELECT p.id, p.full_name as nome, p.email, p.user_type as role FROM public.profiles p WHERE p.user_type = \'paciente\''
    );
    return res.rows.map(r => ({
      id: r.id,
      nome: r.nome,
      email: r.email,
      role: r.role,
      ativo: true,
      senhaHash: '',
    }));
  }

  async save(user: User): Promise<void> {
    await this.pool.query(
      'INSERT INTO public.profiles (id, full_name, user_type) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET full_name = $2, user_type = $3',
      [user.id, user.nome, user.role]
    );
  }

  // --- FichaRepository ---

  async listar(): Promise<FichaPaciente[]> {
    const res = await this.pool.query(
      'SELECT f.id, p.full_name as nome, p.email, pt.birth_date as "data_nascimento", f.numero_prontuario, f.telefone, f.responsavel, f.observacoes, f.criado_em as "criado_em", f.criado_por as "criado_por", f.atualizado_em as "atualizado_em" FROM public.paciente_fichas f JOIN public.patients pt ON f.paciente_id = pt.id JOIN public.profiles p ON pt.id = p.id'
    );
    return res.rows.map(r => ({
      id: r.id,
      nome: r.nome,
      email: r.email,
      data_nascimento: r.data_nascimento,
      numero_prontuario: r.numero_prontuario,
      telefone: r.telefone,
      responsavel: r.responsavel,
      observacoes: r.observacoes,
      criado_em: r.criado_em,
      criado_por: r.criado_por,
      atualizado_em: r.atualizado_em,
    }));
  }

  async buscar(id: string): Promise<FichaPaciente | null> {
    const res = await this.pool.query('SELECT f.*, p.full_name as nome, p.email, pt.birth_date as "data_nascimento" FROM public.paciente_fichas f JOIN public.patients pt ON f.paciente_id = pt.id JOIN public.profiles p ON pt.id = p.id WHERE f.id = $1', [id]);
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      nome: r.nome,
      email: r.email,
      data_nascimento: r.data_nascimento,
      numero_prontuario: r.numero_prontuario,
      telefone: r.telefone,
      responsavel: r.responsavel,
      observacoes: r.observacoes,
      criado_em: r.criado_em,
      criado_por: r.criado_por,
      atualizado_em: r.atualizado_em,
    };
  }

  async buscarPorProntuario(numero: string): Promise<FichaPaciente | null> {
    const res = await this.pool.query('SELECT f.*, p.full_name as nome, p.email, pt.birth_date as "data_nascimento" FROM public.paciente_fichas f JOIN public.patients pt ON f.paciente_id = pt.id JOIN public.profiles p ON pt.id = p.id WHERE f.numero_prontuario = $1', [numero]);
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      nome: r.nome,
      email: r.email,
      data_nascimento: r.data_nascimento,
      numero_prontuario: r.numero_prontuario,
      telefone: r.telefone,
      responsavel: r.responsavel,
      observacoes: r.observacoes,
      criado_em: r.criado_em,
      criado_por: r.criado_por,
      atualizado_em: r.atualizado_em,
    };
  }

  async salvar(ficha: FichaPaciente): Promise<void> {
    await this.pool.query(
      `INSERT INTO public.paciente_fichas 
      (id, paciente_id, numero_prontuario, telefone, responsavel, observacoes, criado_em, criado_por, atualizado_em)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (id) DO UPDATE SET 
      telefone = $4, responsavel = $5, observacoes = $6, atualizado_em = $9`,
      [
        ficha.id,
        ficha.id,
        ficha.numero_prontuario,
        ficha.telefone,
        ficha.responsavel,
        ficha.observacoes,
        ficha.criado_em,
        ficha.criado_por,
        ficha.atualizado_em,
      ]
    );
  }

  async listarSumariosPaciente(pacienteId: string): Promise<SumarioPaciente[]> {
    const res = await this.pool.query('SELECT * FROM public.sumarios_paciente WHERE paciente_id = $1', [pacienteId]);
    return res.rows.map(r => ({
      id: r.id,
      paciente_id: r.paciente_id,
      titulo: r.titulo,
      origem: r.origem,
      nome_arquivo: r.nome_arquivo,
      texto: r.texto,
      transcricao_ia: r.transcricao_ia,
      criado_em: r.criado_em,
      criado_por: r.criado_por,
    }));
  }

  async buscarSumarioPaciente(id: string): Promise<SumarioPaciente | null> {
    const res = await this.pool.query('SELECT * FROM public.sumarios_paciente WHERE id = $1', [id]);
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      paciente_id: r.paciente_id,
      titulo: r.titulo,
      origem: r.origem,
      nome_arquivo: r.nome_arquivo,
      texto: r.texto,
      transcricao_ia: r.transcricao_ia,
      criado_em: r.criado_em,
      criado_por: r.criado_por,
    };
  }

  async salvarSumario(sumario: SumarioPaciente): Promise<void> {
    await this.pool.query(
      `INSERT INTO public.sumarios_paciente 
      (id, paciente_id, titulo, origem, nome_arquivo, texto, transcricao_ia, criado_em, criado_por)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        sumario.id,
        sumario.paciente_id,
        sumario.titulo,
        sumario.origem,
        sumario.nome_arquivo,
        sumario.texto,
        sumario.transcricao_ia,
        sumario.criado_em,
        sumario.criado_por,
      ]
    );
  }

  // --- AltaRepository ---

  async listarSumariosCatalogo(): Promise<SumarioCatalogo[]> {
    const res = await this.pool.query('SELECT id, titulo, descricao, texto FROM public.sumarios_catalogo');
    return res.rows.map(r => ({
      id: r.id,
      titulo: r.titulo,
      descricao: r.descricao,
      texto: r.texto,
    }));
  }

  async buscarSumarioCatalogo(id: string): Promise<SumarioCatalogo | null> {
    const res = await this.pool.query('SELECT id, titulo, descricao, texto FROM public.sumarios_catalogo WHERE id = $1', [id]);
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      titulo: r.titulo,
      descricao: r.descricao,
      texto: r.texto,
    };
  }

  async salvarExtracao(extracao: ExtracaoAlta): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      
      await client.query(
        `INSERT INTO public.extracoes_alta 
        (id, paciente_id, profissional_id, origem, sumario_id, sumario_paciente_id, nome_arquivo, transcricao_ia, texto_original, status, nao_informado, criado_em, aprovado_em, plano_id, ia_modelo, ia_tokens_entrada, ia_tokens_saida, ia_duracao_ms, ia_reparos)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
        [
          extracao.id,
          extracao.paciente_id,
          extracao.profissional_id,
          extracao.origem,
          extracao.sumario_id,
          extracao.sumario_paciente_id,
          extracao.nome_arquivo,
          extracao.transcricao_ia,
          extracao.texto_original,
          extracao.status,
          extracao.nao_informado,
          extracao.criado_em,
          extracao.aprovado_em,
          extracao.plano_id,
          extracao.ia?.modelo,
          extracao.ia?.tokens_entrada,
          extracao.ia?.tokens_saida,
          extracao.ia?.duracao_ms,
          extracao.ia?.reparos,
        ]
      );

      if (extracao.sugestoes && extracao.sugestoes.length > 0) {
        for (const s of extracao.sugestoes) {
          await client.query(
            `INSERT INTO public.sugestoes_extracao (id, extracao_id, categoria, titulo, descricao, trecho_origem, origem_verificada)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [s.id, extracao.id, s.categoria, s.titulo, s.descricao, s.trecho_origem, s.origem_verificada]
          );
        }
      }

      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async buscarExtracao(id: string): Promise<ExtracaoAlta | null> {
    const res = await this.pool.query('SELECT * FROM public.extracoes_alta WHERE id = $1', [id]);
    if (res.rows.length === 0) return null;
    const e = res.rows[0];

    const sugRes = await this.pool.query('SELECT * FROM public.sugestoes_extracao WHERE extracao_id = $1', [id]);
    const sugestoes: any[] = sugRes.rows.map(s => ({
      id: s.id,
      categoria: s.categoria,
      titulo: s.titulo,
      descricao: s.descricao,
      trecho_origem: s.trecho_origem,
      origem_verificada: s.origem_verificada,
    }));

    return {
      id: e.id,
      paciente_id: e.paciente_id,
      profissional_id: e.profissional_id,
      origem: e.origem,
      sumario_id: e.sumario_id,
      sumario_paciente_id: e.sumario_paciente_id,
      nome_arquivo: e.nome_arquivo,
      transcricao_ia: e.transcricao_ia,
      texto_original: e.texto_original,
      status: e.status,
      nao_informado: e.nao_informado,
      criado_em: e.criado_em,
      aprovado_em: e.aprovado_em,
      plano_id: e.plano_id,
      ia: e.ia_modelo ? {
        modelo: e.ia_modelo,
        tokens_entrada: e.ia_tokens_entrada,
        tokens_saida: e.ia_tokens_saida,
        duracao_ms: e.ia_duracao_ms,
        reparos: e.ia_reparos,
      } : undefined,
      sugestoes,
    } as any;
  }

  async listarExtracoesDoProfissional(profissionalId: string): Promise<ExtracaoAlta[]> {
    const res = await this.pool.query('SELECT * FROM public.extracoes_alta WHERE profissional_id = $1', [profissionalId]);
    return res.rows.map(r => ({
      id: r.id,
      paciente_id: r.paciente_id,
      profissional_id: r.profissional_id,
      origem: r.origem,
      sumario_id: r.sumario_id,
      sumario_paciente_id: r.sumario_paciente_id,
      nome_arquivo: r.nome_arquivo,
      transcricao_ia: r.transcricao_ia,
      texto_original: r.texto_original,
      status: r.status,
      nao_informado: r.nao_informado,
      criado_em: r.criado_em,
      aprovado_em: r.aprovado_em,
      plano_id: r.plano_id,
      ia: r.ia_modelo ? {
        modelo: r.ia_modelo,
        tokens_entrada: r.ia_tokens_entrada,
        tokens_saida: r.ia_tokens_saida,
        duracao_ms: r.ia_duracao_ms,
        reparos: r.ia_reparos,
      } : undefined,
      sugestoes: [] 
    }) as any);
  }

  async salvarPlano(plano: PlanoAlta): Promise<void> {
    await this.pool.query(
      `INSERT INTO public.planos_alta 
      (id, paciente_id, profissional_id, extracao_id, criado_em, versao_termo, profissional_nome, registrado_em, hash_conteudo, declaracoes_aceitas)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        plano.id,
        plano.paciente_id,
        plano.profissional_id,
        plano.extracao_id,
        plano.criado_em,
        plano.aceite.versao_termo,
        plano.aceite.profissional_nome,
        plano.aceite.registrado_em,
        plano.aceite.hash_conteudo,
        JSON.stringify(plano.aceite.declaracoes.map((d: any) => d.id)),
      ]
    );
  }

  async buscarPlanoDoPaciente(pacienteId: string): Promise<PlanoAlta | null> {
    const res = await this.pool.query(
      `SELECT p.* FROM public.planos_alta p 
       JOIN public.extracoes_alta e ON p.extracao_id = e.id 
       WHERE e.paciente_id = $1 ORDER BY p.criado_em DESC LIMIT 1`,
      [pacienteId]
    );
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      paciente_id: r.paciente_id,
      profissional_id: r.profissional_id,
      extracao_id: r.extracao_id,
      criado_em: r.criado_em,
      itens: [], 
      aceite: {
        versao_termo: r.versao_termo,
        declaracoes: [], 
        profissional_id: r.profissional_id,
        profissional_nome: r.profissional_nome,
        registrado_em: r.registrado_em,
        hash_conteudo: r.hash_conteudo,
      }
    } as any;
  }

  async buscarPlano(id: string): Promise<PlanoAlta | null> {
    const res = await this.pool.query('SELECT * FROM public.planos_alta WHERE id = $1', [id]);
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
        id: r.id,
        paciente_id: r.paciente_id,
        profissional_id: r.profissional_id,
        extracao_id: r.extracao_id,
        criado_em: r.criado_em,
        itens: [], 
        aceite: {
          versao_termo: r.versao_termo,
          declaracoes: [],
          profissional_id: r.profissional_id,
          profissional_nome: r.profissional_nome,
          registrado_em: r.registrado_em,
          hash_conteudo: r.hash_conteudo,
        }
      } as any;
  }
}
